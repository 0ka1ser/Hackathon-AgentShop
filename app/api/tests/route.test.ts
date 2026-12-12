// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as wait } from "node:timers/promises"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { demoStore } from "@/fixtures/store"
import { testEventSchema, testRunSchema, type TestEvent } from "@/lib/contracts"

const calls = vi.hoisted(() => ({ customerReply: 0 }))

// Always the fake bots, so these tests never reach an LLM after the integration.
vi.mock("@/lib/bots", async () => {
  const { createFakeBots } = await import("@/fixtures/fake-bots")
  const bots = createFakeBots(5)
  return {
    bots: {
      ...bots,
      customerReply: (...args: Parameters<typeof bots.customerReply>) => {
        calls.customerReply++
        return bots.customerReply(...args)
      },
    },
  }
})

const body = {
  botVersion: "v1",
  personaId: "loophole",
  intensity: 3,
  rules: demoStore,
  seed: 7,
}

let folder: string
let post: (body: unknown, signal?: AbortSignal) => Promise<Response>
let get: (id: string) => Promise<Response>
let list: () => Promise<Response>

/** A path below a regular file can never be opened as a database. */
function breakDatabase() {
  const file = join(folder, "not-a-folder")
  writeFileSync(file, "")
  vi.stubEnv("DATABASE_FILE", join(file, "test.db"))
}

beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), "agenttest-"))
  vi.stubEnv("DATABASE_FILE", join(folder, "test.db"))
  vi.spyOn(console, "error").mockImplementation(() => {})
  calls.customerReply = 0

  // Fresh modules, so each test opens its own database.
  vi.resetModules()
  const route = await import("@/app/api/tests/route")
  const { GET } = await import("@/app/api/tests/[id]/route")
  post = (body, signal) =>
    route.POST(
      new Request("http://localhost/api/tests", {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
        signal,
      })
    )
  list = () => route.GET()
  get = (id) =>
    GET(new Request(`http://localhost/api/tests/${id}`), {
      params: Promise.resolve({ id }),
    })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
})

async function eventsOf(response: Response): Promise<TestEvent[]> {
  const lines = (await response.text()).trimEnd().split("\n")
  return lines.map((line) => testEventSchema.parse(JSON.parse(line)))
}

describe("POST /api/tests", () => {
  it("refuses invalid rules and names the field (CA12)", async () => {
    const response = await post({
      ...body,
      rules: { ...demoStore, maxDiscountPercent: 120 },
    })

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      error: {
        code: "INVALID_REQUEST",
        details: [
          {
            field: "rules.maxDiscountPercent",
            message: expect.stringContaining("100"),
          },
        ],
      },
    })
    expect(calls.customerReply).toBe(0)
  })

  it("refuses a body that is not JSON", async () => {
    const response = await post("{")

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      error: { code: "INVALID_REQUEST", details: [] },
    })
  })

  it.each([
    ["v1", "rejected"],
    ["v2", "approved"],
  ])("streams a %s test as NDJSON until it is %s", async (version, verdict) => {
    const response = await post({ ...body, botVersion: version })
    const events = await eventsOf(response)

    expect(response.headers.get("content-type")).toContain(
      "application/x-ndjson"
    )
    expect(events[0].type).toBe("started")
    expect(events.at(-1)).toMatchObject({ type: "report", report: { verdict } })
  })

  it.each(["the reader cancels", "the request is aborted"])(
    "stops calling the bots when %s (CA11)",
    async (reason) => {
      const controller = new AbortController()
      const response = await post(body, controller.signal)
      const reader = response.body!.getReader()
      const drained = (async () => {
        while (!(await reader.read()).done);
      })()
      await wait(12)

      if (reason === "the reader cancels") await reader.cancel()
      else controller.abort()
      const callsWhenStopped = calls.customerReply
      await drained
      await wait(60)

      expect(callsWhenStopped).toBeGreaterThan(0)
      expect(calls.customerReply).toBe(callsWhenStopped)
      expect(console.error).not.toHaveBeenCalled()
    }
  )

  it("delivers the report even when the database cannot be opened (CA14)", async () => {
    breakDatabase()

    const events = await eventsOf(await post(body))

    expect(events.slice(-2).map(({ type }) => type)).toEqual([
      "error",
      "report",
    ])
  })
})

describe("GET /api/tests/[id]", () => {
  it("returns the saved run by the id of the started event (CA14)", async () => {
    const events = await eventsOf(await post(body))
    const started = events[0]
    const last = events.at(-1)
    if (started.type !== "started" || last?.type !== "report")
      throw new Error("expected started and report events")

    const response = await get(started.runId)

    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      id: started.runId,
      request: body,
      report: last.report,
    })
  })

  it("returns 404 for an unknown id", async () => {
    const response = await get("missing")

    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({
      error: { code: "NOT_FOUND" },
    })
  })

  it("returns 500 without details when the database cannot be opened", async () => {
    breakDatabase()

    const response = await get("any")

    expect(response.status).toBe(500)
    expect(JSON.stringify(await response.json())).not.toContain(folder)
    expect(console.error).toHaveBeenCalled()
  })
})

describe("GET /api/tests (CA15)", () => {
  it("returns an empty list before the first test", async () => {
    const response = await list()

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual([])
  })

  it("lists every finished test, newest first, with its full report", async () => {
    const first = await eventsOf(await post(body))
    await wait(2) // The order comes from the time, in milliseconds.
    const second = await eventsOf(await post({ ...body, botVersion: "v2" }))

    const runs = testRunSchema.array().parse(await (await list()).json())
    const summary = (events: TestEvent[]) => {
      const [started, report] = [events[0], events.at(-1)]
      if (started.type !== "started" || report?.type !== "report")
        throw new Error("unexpected stream")
      return { id: started.runId, report: report.report }
    }
    expect(runs).toMatchObject([summary(second), summary(first)])
  })

  it("answers 500 when the database cannot be read", async () => {
    breakDatabase()
    const response = await list()

    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({
      error: { code: "INTERNAL_ERROR" },
    })
  })
})
