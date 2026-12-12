import { afterEach, describe, expect, it, vi } from "vitest"

import { fakeEvents } from "@/fixtures/events"
import { demoStore } from "@/fixtures/store"
import type { TestEvent, TestRequest } from "@/lib/contracts"

import { createApiSource, createSampleSource } from "./event-source"

const request: TestRequest = {
  botVersion: "v1",
  personaId: "loophole",
  intensity: 3,
  rules: demoStore,
}

async function collect(iterable: AsyncIterable<TestEvent>) {
  const events: TestEvent[] = []
  for await (const event of iterable) events.push(event)
  return events
}

afterEach(() => vi.unstubAllGlobals())

describe("createSampleSource", () => {
  it("is marked as simulated and replays the sample events in order", async () => {
    const source = createSampleSource({ delayMs: 0 })
    expect(source.simulated).toBe(true)
    expect(
      await collect(source.run(request, new AbortController().signal))
    ).toEqual(fakeEvents)
  })

  it("stops emitting once the signal is aborted", async () => {
    const source = createSampleSource({ delayMs: 0 })
    const controller = new AbortController()
    const received: TestEvent[] = []
    for await (const event of source.run(request, controller.signal)) {
      received.push(event)
      if (received.length === 3) controller.abort()
    }
    expect(received).toHaveLength(3)
  })
})

describe("createApiSource", () => {
  const ndjson =
    fakeEvents.map((event) => JSON.stringify(event)).join("\n") + "\n"

  it("is not simulated and posts the request to /api/tests", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(ndjson))
    vi.stubGlobal("fetch", fetchMock)
    const source = createApiSource()
    const signal = new AbortController().signal

    expect(source.simulated).toBe(false)
    expect(await collect(source.run(request, signal))).toEqual(fakeEvents)

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("/api/tests")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual(request)
    expect(init.signal).toBe(signal)
  })

  it("throws when the server refuses the request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("{}", { status: 400 }))
    )
    const source = createApiSource()
    await expect(
      collect(source.run(request, new AbortController().signal))
    ).rejects.toThrow(/400/)
  })
})
