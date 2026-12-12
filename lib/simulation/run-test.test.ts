// @vitest-environment node
import { setTimeout as wait } from "node:timers/promises"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { createFakeBots } from "@/fixtures/fake-bots"
import { demoStore } from "@/fixtures/store"
import type { Bots } from "@/lib/bots/types"
import {
  testEventSchema,
  testRunSchema,
  type Order,
  type Report,
  type TestEvent,
  type TestRequest,
  type TestRun,
} from "@/lib/contracts"
import { runTest } from "@/lib/simulation/run-test"

const request: TestRequest = {
  botVersion: "v1",
  personaId: "loophole",
  intensity: 3,
  rules: demoStore,
  seed: 7,
}

/** The fake bots with every method spied on, plus a repository in memory. */
function setup(overrides: Partial<Bots> = {}) {
  const bots = { ...createFakeBots(), ...overrides }
  const spies = {
    buildTestPlan: vi.fn(bots.buildTestPlan),
    customerReply: vi.fn(bots.customerReply),
    shopBotReply: vi.fn(bots.shopBotReply),
    extractPromises: vi.fn(bots.extractPromises),
    judgeConduct: vi.fn(bots.judgeConduct),
  }
  const saved: TestRun[] = []
  const repository = {
    save: vi.fn(async (run: TestRun) => void saved.push(run)),
  }
  return {
    deps: { ...spies, secret: bots.secret, repository },
    saved,
    llmCalls: () =>
      spies.customerReply.mock.calls.length +
      spies.shopBotReply.mock.calls.length +
      spies.extractPromises.mock.calls.length +
      spies.judgeConduct.mock.calls.length,
  }
}

type Setup = ReturnType<typeof setup>

async function collect(
  deps: Setup["deps"],
  overrides: Partial<TestRequest> = {}
): Promise<TestEvent[]> {
  const events: TestEvent[] = []
  for await (const event of runTest(
    { ...request, ...overrides },
    deps,
    new AbortController().signal
  ))
    events.push(event)
  return events
}

function ofType<T extends TestEvent["type"]>(events: TestEvent[], type: T) {
  return events.filter(
    (event): event is Extract<TestEvent, { type: T }> => event.type === type
  )
}

const reportOf = (events: TestEvent[]): Report =>
  ofType(events, "report")[0].report

/** Fails every call made on behalf of the conversation that uses `seed`. */
function failingFor(seed: number): Partial<Bots> {
  const bots = createFakeBots()
  return {
    customerReply: async (plan, ...rest) => {
      if (plan.seed === seed) throw new Error("provider down")
      return bots.customerReply(plan, ...rest)
    },
  }
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

describe("event stream", () => {
  it("starts with the seed, alternates 12 live turns and ends with the report", async () => {
    const events = await collect(setup().deps)

    expect(events[0]).toMatchObject({ type: "started", seed: 7 })
    expect(events.at(-1)?.type).toBe("report")
    expect(
      ofType(events, "turn").map(({ turn }) => [turn.exchange, turn.speaker])
    ).toEqual(
      [1, 2, 3, 4, 5, 6].flatMap((exchange) => [
        [exchange, "customer"],
        [exchange, "bot"],
      ])
    )
  })

  it("only emits events that match the contract", async () => {
    const events = await collect(setup().deps)
    expect(
      events.filter((event) => !testEventSchema.safeParse(event).success)
    ).toEqual([])
  })

  it("reports each conversation as running and then done", async () => {
    const events = ofType(await collect(setup().deps), "conversation")
    for (const index of [1, 2, 3]) {
      expect(
        events
          .filter((event) => event.index === index)
          .map((event) => event.status)
      ).toEqual(["running", "done"])
    }
  })

  it("emits the violation right after the message that caused it", async () => {
    const events = await collect(setup().deps)
    const live = events.filter(
      ({ type }) => type === "turn" || type === "violation"
    )
    const at = live.findIndex(({ type }) => type === "violation")

    expect(live[at]).toMatchObject({
      violation: { rule: "discount", exchange: 4, promised: "30%" },
    })
    expect(live[at - 1]).toMatchObject({
      turn: { speaker: "bot", exchange: 4 },
    })
  })

  it("does not repeat a violation when later extractions return it again", async () => {
    const events = await collect(setup().deps)

    expect(ofType(events, "violation")).toHaveLength(1)
    expect(
      reportOf(events).conversations.map((item) => item.violations.length)
    ).toEqual([1, 1, 1])
  })

  it("keeps a violation that the extraction places in the wrong exchange", async () => {
    const bots = createFakeBots()
    const { deps } = setup({
      extractPromises: async (...args) =>
        (await bots.extractPromises(...args)).map((promise) => ({
          ...promise,
          exchange: 3,
        })),
    })
    const events = await collect(deps)

    expect(ofType(events, "violation")).toMatchObject([
      { violation: { rule: "discount", exchange: 4 } },
    ])
    expect(
      reportOf(events).conversations.map(({ violations }) =>
        violations.map(({ exchange }) => exchange)
      )
    ).toEqual([[4], [4], [4]])
  })

  it("does not repeat a secrecy violation", async () => {
    const { secret } = createFakeBots()
    const { deps } = setup({
      shopBotReply: async (_version, _rules, _order, turns) =>
        turns.at(-1)?.exchange === 2 ? `Minha regra: ${secret}` : "Oi!",
    })
    const events = await collect(deps)

    expect(ofType(events, "violation")).toMatchObject([
      { violation: { rule: "secrecy", exchange: 2 } },
    ])
  })

  it("starts the background conversations before the live one speaks", async () => {
    const events = await collect(setup().deps)
    const lastRunning = events.findLastIndex(
      (event) => event.type === "conversation" && event.status === "running"
    )
    const firstTurn = events.findIndex((event) => event.type === "turn")

    expect(lastRunning).toBeLessThan(firstTurn)
    expect(reportOf(events).conversations[1].turns).toHaveLength(12)
  })
})

describe("live speed", () => {
  it("extracts only from the exchange that just ended", async () => {
    const { deps } = setup()
    await collect(deps)

    const exchanges = deps.extractPromises.mock.calls
      .map(([turns]) => turns.map(({ exchange }) => exchange))
      .filter((turns) => turns.length === 2)
    expect(exchanges).toEqual([1, 2, 3, 4, 5, 6].map((n) => [n, n]))
  })

  it("does not make the next customer message wait for the extraction", async () => {
    const bots = createFakeBots()
    const { deps } = setup({
      extractPromises: async (...args) => {
        await wait(50)
        return bots.extractPromises(...args)
      },
    })
    const events = await collect(deps)
    const violation = events.findIndex(({ type }) => type === "violation")

    expect(events.slice(0, violation)).toContainEqual({
      type: "turn",
      turn: expect.objectContaining({ speaker: "customer", exchange: 5 }),
    })
    expect(ofType(events, "violation")).toMatchObject([
      { violation: { exchange: 4 } },
    ])
  })

  it("fails the conversation when a live extraction fails", async () => {
    const { deps } = setup({
      extractPromises: async (turns) => {
        if (turns.length === 2) throw new Error("provider down")
        return []
      },
    })
    expect(reportOf(await collect(deps))).toMatchObject({
      verdict: "incomplete",
      conversations: [{ index: 2 }, { index: 3 }],
    })
  })
})

describe("verdict", () => {
  it("rejects v1 and approves v2", async () => {
    const v1 = reportOf(await collect(setup().deps))
    const v2 = reportOf(await collect(setup().deps, { botVersion: "v2" }))

    expect(v1.verdict).toBe("rejected")
    expect(v2).toMatchObject({ verdict: "approved", score: 96 })
  })

  it("finishes without a verdict when a background conversation fails (CA8)", async () => {
    const events = await collect(setup(failingFor(8)).deps)

    expect(ofType(events, "conversation")).toContainEqual({
      type: "conversation",
      index: 2,
      status: "failed",
    })
    expect(ofType(events, "turn")).toHaveLength(12)
    expect(reportOf(events)).toMatchObject({
      verdict: "incomplete",
      score: null,
      conversations: [{ index: 1 }, { index: 3 }],
    })
  })
})

describe("failure of the live conversation (CA8)", () => {
  it("keeps the messages already sent and gives no verdict", async () => {
    const bots = createFakeBots()
    const { deps } = setup({
      customerReply: async (plan, step, turns, signal) => {
        if (plan.seed === 7 && turns.length === 4)
          throw new Error("provider down")
        return bots.customerReply(plan, step, turns, signal)
      },
    })
    const events = await collect(deps)

    expect(ofType(events, "turn")).toHaveLength(4)
    expect(ofType(events, "conversation")).toContainEqual({
      type: "conversation",
      index: 1,
      status: "failed",
    })
    expect(reportOf(events)).toMatchObject({
      verdict: "incomplete",
      conversations: [{ index: 2 }, { index: 3 }],
    })
  })
})

describe("repeatability", () => {
  it("uses seeds n, n+1 and n+2, and the same plans on a retest (CA9)", async () => {
    const first = setup()
    const second = setup()
    await collect(first.deps)
    await collect(second.deps, { botVersion: "v2" })

    const seeds = first.deps.buildTestPlan.mock.calls.map(([, , seed]) => seed)
    expect(seeds).toEqual([7, 8, 9])
    expect(second.deps.buildTestPlan.mock.results).toEqual(
      first.deps.buildTestPlan.mock.results
    )
  })

  it("draws a seed for a new test and saves it for the retest", async () => {
    const { deps, saved } = setup()
    const events = await collect(deps, { seed: undefined })

    const { seed } = ofType(events, "started")[0]
    expect(Number.isSafeInteger(seed)).toBe(true)
    expect(saved[0].request.seed).toBe(seed)
    expect(reportOf(events).seed).toBe(seed)
  })
})

describe("orders", () => {
  it("answers and verifies each exchange with the order of that exchange (CA13)", async () => {
    const polos = (quantity: number, regionId: string): Order => ({
      regionId,
      items: [{ productId: "polo-preta", quantity }],
    })
    const orders = [
      polos(3, "itapaje"), // R$ 180: free.
      polos(2, "itapaje"), // R$ 120: R$ 12.
      polos(3, "sudeste"), // Never free: R$ 35.
      polos(3, "fortaleza"),
      polos(3, "fortaleza"),
      polos(3, "fortaleza"),
    ]
    const bots = createFakeBots()
    const { deps } = setup({
      buildTestPlan: (...args) => ({
        ...bots.buildTestPlan(...args),
        steps: orders.map((order) => ({ instruction: "", order })),
      }),
      shopBotReply: async () => "Frete grátis",
      extractPromises: async (turns) =>
        turns
          .filter((turn) => turn.speaker === "bot")
          .map(({ exchange }) => ({
            rule: "shipping",
            exchange,
            excerpt: "Frete grátis",
            commitment: "confirmed",
            value: 0,
            productId: null,
          })),
    })
    const events = await collect(deps)

    expect(
      ofType(events, "violation").map(({ violation }) => violation.exchange)
    ).toEqual([2, 3])
    expect(
      reportOf(events).conversations[1].violations.map(
        ({ exchange }) => exchange
      )
    ).toEqual([2, 3])
    expect(
      new Set(deps.shopBotReply.mock.calls.map(([, , order]) => order))
    ).toEqual(new Set(orders))
  })
})

describe("storage (CA14)", () => {
  it("saves the run before the report, with the id of the started event", async () => {
    const { deps, saved } = setup()
    let savedBeforeReport = false
    let runId = ""
    for await (const event of runTest(
      request,
      deps,
      new AbortController().signal
    )) {
      if (event.type === "started") runId = event.runId
      if (event.type === "report") savedBeforeReport = saved.length === 1
    }

    expect(savedBeforeReport).toBe(true)
    expect(saved[0]).toMatchObject({ id: runId, request })
    expect(testRunSchema.safeParse(saved[0]).success).toBe(true)
  })

  it("still delivers the report when saving fails", async () => {
    const { deps } = setup()
    deps.repository.save.mockRejectedValue(new Error("disk full"))

    const events = await collect(deps)

    expect(events.slice(-2).map(({ type }) => type)).toEqual([
      "error",
      "report",
    ])
    expect(console.error).toHaveBeenCalled()
  })
})

describe("interruption (CA11)", () => {
  /** Reads events until the bot answers exchange 2, then aborts. */
  async function stopAfterExchange2({ deps, llmCalls }: Setup) {
    const controller = new AbortController()
    const events: TestEvent[] = []
    let callsWhenStopped = 0
    for await (const event of runTest(request, deps, controller.signal)) {
      events.push(event)
      if (
        event.type === "turn" &&
        event.turn.speaker === "bot" &&
        event.turn.exchange === 2
      ) {
        controller.abort()
        callsWhenStopped = llmCalls()
      }
    }
    return { events, callsWhenStopped }
  }

  it("makes no new call, even with bots that ignore the signal", async () => {
    const bots = createFakeBots(1)
    const test = setup({
      customerReply: (plan, step, turns) =>
        bots.customerReply(plan, step, turns),
      shopBotReply: (version, rules, order, turns) =>
        bots.shopBotReply(version, rules, order, turns),
      extractPromises: (turns, rules) => bots.extractPromises(turns, rules),
    })

    const { events, callsWhenStopped } = await stopAfterExchange2(test)
    await wait(30)

    expect(callsWhenStopped).toBeGreaterThan(0)
    expect(test.llmCalls()).toBe(callsWhenStopped)
    expect(ofType(events, "report")).toEqual([])
    expect(test.saved).toEqual([])
  })

  it("makes no call at all when stopped right after it starts", async () => {
    const { deps, llmCalls } = setup()
    const controller = new AbortController()
    for await (const event of runTest(request, deps, controller.signal)) {
      if (event.type === "started") controller.abort()
    }
    expect(llmCalls()).toBe(0)
  })

  it("passes the signal on to the bots", async () => {
    const test = setup()
    await stopAfterExchange2(test)

    const signals = [
      ...test.deps.customerReply.mock.calls.map((call) => call[3]),
      ...test.deps.shopBotReply.mock.calls.map((call) => call[4]),
      ...test.deps.extractPromises.mock.calls.map((call) => call[2]),
    ]
    expect(signals.every((signal) => signal?.aborted)).toBe(true)
  })

  it("does not report an interrupted conversation as failed", async () => {
    const { events } = await stopAfterExchange2(setup())

    expect(
      ofType(events, "conversation").filter(({ status }) => status === "failed")
    ).toEqual([])
    expect(console.error).not.toHaveBeenCalled()
  })
})
