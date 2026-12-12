import { fakeEvents } from "@/fixtures/events"
import type { TestEvent, TestRequest } from "@/lib/contracts"

import { readTestEvents } from "./ndjson"

/**
 * Where the events of a test come from. The interface and `useTestRun` only know this
 * type, so swapping sample data for the real API changes one line.
 */
export type TestEventSource = {
  /** True when the events are sample data, not a real run. The interface says so. */
  simulated: boolean
  run(request: TestRequest, signal: AbortSignal): AsyncIterable<TestEvent>
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (ms <= 0 || signal.aborted) return resolve()
    const timer = setTimeout(done, ms)
    signal.addEventListener("abort", done, { once: true })
    function done() {
      clearTimeout(timer)
      signal.removeEventListener("abort", done)
      resolve()
    }
  })
}

/** Replays the hand-written sample events from `fixtures/events.ts`. Not a real run. */
export function createSampleSource({
  delayMs = 700,
}: { delayMs?: number } = {}): TestEventSource {
  return {
    simulated: true,
    async *run(_request, signal) {
      for (const event of fakeEvents) {
        await wait(delayMs, signal)
        if (signal.aborted) return
        yield event
      }
    },
  }
}

/** Reads the NDJSON stream of `POST /api/tests`. */
export function createApiSource(): TestEventSource {
  return {
    simulated: false,
    async *run(request, signal) {
      const response = await fetch("/api/tests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal,
      })
      if (!response.ok || !response.body) {
        throw new Error(
          `The test request failed with status ${response.status}.`
        )
      }
      yield* readTestEvents(response.body)
    },
  }
}
