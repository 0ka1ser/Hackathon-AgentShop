import { act, renderHook } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { fakeEvents, fakeReport } from "@/fixtures/events"
import { demoStore } from "@/fixtures/store"
import type { TestEvent, TestRequest } from "@/lib/contracts"

import type { TestEventSource } from "./event-source"
import { useTestRun } from "./use-test-run"

const request: TestRequest = {
  botVersion: "v1",
  personaId: "loophole",
  intensity: 3,
  rules: demoStore,
}

/** A source the test drives by hand, one event at a time. */
function manualSource(simulated = true) {
  const calls: { request: TestRequest; signal: AbortSignal }[] = []
  const streams: ReturnType<typeof createStream>[] = []

  function createStream() {
    const queue: (IteratorResult<TestEvent> | Error)[] = []
    let wake: (() => void) | null = null
    const signal = () => {
      wake?.()
      wake = null
    }
    return {
      push(event: TestEvent) {
        queue.push({ done: false, value: event })
        signal()
      },
      end() {
        queue.push({ done: true, value: undefined })
        signal()
      },
      fail(error: Error) {
        queue.push(error)
        signal()
      },
      iterable: {
        [Symbol.asyncIterator]() {
          return {
            async next() {
              while (queue.length === 0)
                await new Promise<void>((resolve) => (wake = resolve))
              const item = queue.shift()!
              if (item instanceof Error) throw item
              return item
            },
            async return() {
              return { done: true as const, value: undefined }
            },
          }
        },
      } as AsyncIterable<TestEvent>,
    }
  }

  const source: TestEventSource = {
    simulated,
    run(req, signal) {
      calls.push({ request: req, signal })
      const stream = createStream()
      streams.push(stream)
      return stream.iterable
    },
  }
  return { source, calls, streams }
}

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })

async function feed(stream: { push(e: TestEvent): void }, events: TestEvent[]) {
  for (const event of events) stream.push(event)
  await flush()
}

describe("useTestRun", () => {
  it("starts idle", () => {
    const { source } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    expect(result.current.state.status).toBe("idle")
  })

  it("marks the run as simulated when the source is", async () => {
    const { source } = manualSource(true)
    const { result } = renderHook(() => useTestRun(source))
    act(() => result.current.start(request))
    expect(result.current.state.simulated).toBe(true)
  })

  it("applies events as they arrive and finishes on the report", async () => {
    const { source, streams } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    act(() => result.current.start(request))
    expect(result.current.state.status).toBe("running")

    await feed(streams[0], fakeEvents.slice(0, 8))
    expect(result.current.state.turns).toHaveLength(4)
    expect(result.current.state.status).toBe("running")

    await feed(streams[0], fakeEvents.slice(8))
    streams[0].end()
    await flush()
    expect(result.current.state.turns).toHaveLength(12)
    expect(result.current.state.report).toEqual(fakeReport)
    expect(result.current.state.status).toBe("done")
  })

  it("ignores a second start while a run is in progress", () => {
    const { source, calls } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    act(() => {
      result.current.start(request)
      result.current.start({ ...request, botVersion: "v2" })
    })
    expect(calls).toHaveLength(1)
    expect(calls[0].request.botVersion).toBe("v1")
  })

  it("stop aborts the source, keeps the messages and drops late events", async () => {
    const { source, calls, streams } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    act(() => result.current.start(request))
    await feed(streams[0], fakeEvents.slice(0, 8))

    act(() => result.current.stop())
    expect(calls[0].signal.aborted).toBe(true)
    expect(result.current.state.status).toBe("stopped")

    await feed(streams[0], fakeEvents.slice(8))
    expect(result.current.state.turns).toHaveLength(4)
    expect(result.current.state.report).toBeNull()
  })

  it("does not let a stopped run leak events into the next one", async () => {
    const { source, streams } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    act(() => result.current.start(request))
    act(() => result.current.stop())
    act(() => result.current.start(request))

    // Events 4 to 7 are the first two exchanges, so they carry turns.
    await feed(streams[0], fakeEvents.slice(0, 8))
    expect(result.current.state.turns).toHaveLength(0)

    await feed(streams[1], fakeEvents.slice(0, 8))
    expect(result.current.state.turns).toHaveLength(4)
  })

  it("keeps the messages and fails when the source throws", async () => {
    const { source, streams } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    act(() => result.current.start(request))
    await feed(streams[0], fakeEvents.slice(0, 8))

    streams[0].fail(new Error("boom"))
    await flush()
    expect(result.current.state.status).toBe("failed")
    expect(result.current.state.error).toBeTruthy()
    expect(result.current.state.turns).toHaveLength(4)
  })

  it("fails when the stream ends before the report", async () => {
    const { source, streams } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    act(() => result.current.start(request))
    await feed(streams[0], fakeEvents.slice(0, 4))
    streams[0].end()
    await flush()
    expect(result.current.state.status).toBe("failed")
  })

  it("repeat reuses the seed and configuration, changes the bot and keeps the previous score", async () => {
    const { source, calls, streams } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    act(() => result.current.start(request))
    await feed(streams[0], fakeEvents)
    streams[0].end()
    await flush()
    expect(result.current.state.status).toBe("done")

    act(() => result.current.repeat("v2"))
    expect(calls).toHaveLength(2)
    expect(calls[1].request).toEqual({ ...request, botVersion: "v2", seed: 7 })
    expect(result.current.state.previousScore).toBe(fakeReport.score)
    expect(result.current.state.turns).toHaveLength(0)
  })

  it("repeat does nothing before a first test or while one is running", () => {
    const { source, calls } = manualSource()
    const { result } = renderHook(() => useTestRun(source))
    act(() => result.current.repeat("v2"))
    expect(calls).toHaveLength(0)

    act(() => result.current.start(request))
    act(() => result.current.repeat("v2"))
    expect(calls).toHaveLength(1)
  })

  it("aborts the run when the component unmounts", () => {
    const { source, calls } = manualSource()
    const { result, unmount } = renderHook(() => useTestRun(source))
    act(() => result.current.start(request))
    unmount()
    expect(calls[0].signal.aborted).toBe(true)
  })
})
