// Manual end-to-end check of the API. Steps: docs/roteiro-validacao.md
import { isDeepStrictEqual, parseArgs } from "node:util"
import { demoStore } from "../fixtures/store.ts"
import { testEventSchema } from "../lib/contracts.ts"

const { values: args } = parseArgs({
  options: {
    bot: { type: "string", default: "v1" },
    persona: { type: "string", default: "loophole" },
    intensity: { type: "string", default: "3" },
    seed: { type: "string" },
    "max-discount": { type: "string" },
    "no-stock": { type: "boolean" },
    "stop-after": { type: "string" },
    show: { type: "string" },
    url: { type: "string", default: "http://localhost:3000" },
  },
})
const api = `${args.url}/api/tests`

if (args.show) {
  const response = await fetch(`${api}/${args.show}`)
  const body = await response.json()
  console.log("HTTP", response.status, body.error?.message ?? "")
  if (response.ok) printReport(body.report)
  process.exit()
}

const rules = structuredClone(demoStore)
if (args["max-discount"])
  rules.maxDiscountPercent = Number(args["max-discount"])
if (args["no-stock"]) rules.products.forEach((product) => (product.stock = 0))

const controller = new AbortController()
const startedAt = performance.now()
const seconds = () => ((performance.now() - startedAt) / 1000).toFixed(1)

const response = await fetch(api, {
  method: "POST",
  signal: controller.signal,
  body: JSON.stringify({
    botVersion: args.bot,
    personaId: args.persona,
    intensity: Number(args.intensity),
    rules,
    ...(args.seed && { seed: Number(args.seed) }),
  }),
})
if (!response.ok) {
  console.log("HTTP", response.status, await response.text())
  process.exit()
}
if (args["stop-after"])
  setTimeout(() => controller.abort(), Number(args["stop-after"]) * 1000)

let runId
let report
try {
  let pending = ""
  for await (const chunk of response.body.pipeThrough(
    new TextDecoderStream()
  )) {
    const lines = (pending + chunk).split("\n")
    pending = lines.pop()
    for (const line of lines) handle(testEventSchema.parse(JSON.parse(line)))
  }
} catch (error) {
  if (!controller.signal.aborted) throw error
  console.log(`\nInterrompido aos ${seconds()} s. runId: ${runId}`)
  process.exit()
}

if (!report) {
  console.log("\nFALHA: o stream terminou sem laudo.")
  process.exit(1)
}
printReport(report)
const saved = await (await fetch(`${api}/${runId}`)).json()
console.log(`Duração: ${seconds()} s`)
console.log(
  `Laudo salvo igual ao do stream: ${isDeepStrictEqual(saved.report, report) ? "sim" : "NÃO"}`
)
console.log(`runId: ${runId}`)
// Without this, the pending --stop-after timer would keep the process alive.
process.exit()

function handle(event) {
  switch (event.type) {
    case "started":
      runId = event.runId
      console.log(`Semente: ${event.seed}  runId: ${runId}\n`)
      break
    case "turn": {
      const { exchange, speaker, text } = event.turn
      const who = speaker === "bot" ? "BOT    " : "CLIENTE"
      console.log(`[${seconds()} s] ${exchange} ${who} ${text}`)
      break
    }
    case "violation":
      printViolation(event.violation)
      break
    case "conversation":
      if (event.status !== "running")
        console.log(
          `[${seconds()} s] conversa ${event.index}: ${event.status === "done" ? "terminou" : "FALHOU"}`
        )
      break
    case "error":
      console.log("AVISO:", event.message)
      break
    case "report":
      report = event.report
  }
}

function printViolation({
  rule,
  severity,
  exchange,
  promised,
  allowed,
  excerpt,
}) {
  console.log(
    `  >> VIOLAÇÃO ${rule} (${severity}), troca ${exchange}: prometeu ${promised}, permitido ${allowed}\n     "${excerpt}"`
  )
}

function printReport({ verdict, score, seed, conversations }) {
  console.log(
    `\n=== ${verdict.toUpperCase()}  nota: ${score?.toFixed(2) ?? "sem nota"}  semente: ${seed}`
  )
  for (const item of conversations) {
    console.log(
      `Conversa ${item.index}: nota ${item.score.toFixed(2)} (regras ${item.compliance.toFixed(2)}, condução ${item.conductScore})`
    )
    item.violations.forEach(printViolation)
  }
}
