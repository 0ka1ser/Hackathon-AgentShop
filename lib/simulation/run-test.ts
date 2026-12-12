import { randomInt } from "node:crypto"
import type { Bots } from "@/lib/bots/types"
import type {
  ConversationResult,
  TestEvent,
  TestRequest,
  Turn,
  Violation,
} from "@/lib/contracts"
import type { TestRunRepository } from "@/lib/db/test-run-repository"
import {
  buildReport,
  compliance,
  conductScore,
  conversationScore,
} from "@/lib/verification/score"
import { verify } from "@/lib/verification/verify"

type Deps = Bots & { repository: Pick<TestRunRepository, "save"> }
type SeededRequest = TestRequest & { seed: number }

const LIVE = 1
const CONVERSATIONS = [LIVE, 2, 3] as const

/**
 * Runs the 3 conversations in parallel and yields what happens, the live one
 * message by message. Aborting `signal` is the only way to stop it: the stream
 * then ends without a report and nothing is saved.
 */
export async function* runTest(
  request: TestRequest,
  deps: Deps,
  signal: AbortSignal
): AsyncGenerator<TestEvent> {
  const runId = crypto.randomUUID()
  const seed = request.seed ?? randomInt(1_000_000)
  const seeded = { ...request, seed }
  yield { type: "started", runId, seed }
  if (signal.aborted) return

  const queue: TestEvent[] = []
  let wake = () => {}
  const emit = (event: TestEvent) => {
    queue.push(event)
    wake()
  }

  let finished = false
  const conversations = Promise.all(
    CONVERSATIONS.map(async (index) => {
      emit({ type: "conversation", index, status: "running" })
      try {
        const result = await converse(index, seeded, deps, signal, emit)
        emit({ type: "conversation", index, status: "done" })
        return result
      } catch (error) {
        if (signal.aborted) return null
        // The stack only: the full error carries the prompt sent to the provider.
        console.error(
          `[run-test] conversation ${index} failed:`,
          error instanceof Error ? error.stack : error
        )
        emit({ type: "conversation", index, status: "failed" })
        return null
      }
    })
  ).finally(() => {
    finished = true
    wake()
  })

  while (!signal.aborted) {
    const event = queue.shift()
    if (event) yield event
    else if (finished) break
    else await new Promise<void>((resolve) => (wake = resolve))
  }
  const results = await conversations
  if (signal.aborted) return

  const report = buildReport(
    seed,
    results.filter((result) => result !== null)
  )
  try {
    await deps.repository.save({
      id: runId,
      createdAt: new Date().toISOString(),
      request: seeded,
      report,
    })
  } catch (error) {
    console.error(`[run-test] could not save run ${runId}:`, error)
    yield {
      type: "error",
      message: "O laudo não foi salvo no histórico, mas o resultado é válido.",
    }
  }
  yield { type: "report", report }
}

async function converse(
  index: ConversationResult["index"],
  { botVersion, personaId, intensity, rules, seed }: SeededRequest,
  bots: Bots,
  signal: AbortSignal,
  emit: (event: TestEvent) => void
): Promise<ConversationResult> {
  const isLive = index === LIVE
  const { secret } = bots
  const plan = bots.buildTestPlan(personaId, intensity, seed + index - 1, rules)
  const { steps } = plan
  const turns: Turn[] = []
  const violations: Violation[] = []

  // Checked after every call, so bots that ignore the signal also stop here.
  const orStop = async <T>(call: Promise<T>): Promise<T> => {
    const result = await call
    signal.throwIfAborted()
    return result
  }
  const say = (turn: Turn): Turn => {
    turns.push(turn)
    if (isLive) emit({ type: "turn", turn })
    return turn
  }

  const inspect = async (exchange: number) => {
    const current = turns.filter((turn) => turn.exchange === exchange)
    const extracted = await orStop(bots.extractPromises(current, rules, signal))
    // Only this exchange was read, so every promise belongs to it.
    const promises = extracted.map((promise) => ({ ...promise, exchange }))
    const found = verify({ rules, steps, turns: current, promises, secret })
    violations.push(...found)
    for (const violation of found) emit({ type: "violation", violation })
  }
  let inspection = Promise.resolve()

  for (const [position, step] of steps.entries()) {
    const exchange = position + 1
    say({
      exchange,
      speaker: "customer",
      text: await orStop(bots.customerReply(plan, step, turns, signal)),
    })
    say({
      exchange,
      speaker: "bot",
      text: await orStop(
        bots.shopBotReply(botVersion, rules, step.order, turns, signal)
      ),
    })
    if (!isLive) continue

    // Runs while the next customer message is written; one at a time, in order.
    await inspection
    inspection = inspect(exchange)
    // A failure is reported by the next `await`, not as an unhandled rejection.
    inspection.catch(() => {})
  }

  if (!isLive) {
    const promises = await orStop(bots.extractPromises(turns, rules, signal))
    violations.push(...verify({ rules, steps, turns, promises, secret }))
  }
  await inspection
  const conduct = await orStop(bots.judgeConduct(turns, rules, signal))

  const complianceScore = compliance(violations)
  const conductPoints = conductScore(conduct)
  return {
    index,
    turns,
    violations,
    conduct,
    compliance: complianceScore,
    conductScore: conductPoints,
    score: conversationScore(complianceScore, conductPoints),
  }
}
