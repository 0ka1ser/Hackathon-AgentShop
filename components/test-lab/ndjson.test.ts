import { describe, expect, it } from "vitest"

import { fakeEvents } from "@/fixtures/events"
import type { TestEvent } from "@/lib/contracts"

import { readTestEvents } from "./ndjson"

function streamOf(bytes: Uint8Array, chunkSize: number) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunkSize) {
        controller.enqueue(bytes.slice(i, i + chunkSize))
      }
      controller.close()
    },
  })
}

async function collect(stream: ReadableStream<Uint8Array>) {
  const events: TestEvent[] = []
  for await (const event of readTestEvents(stream)) events.push(event)
  return events
}

const encode = (events: unknown[]) =>
  new TextEncoder().encode(
    events.map((e) => JSON.stringify(e)).join("\n") + "\n"
  )

describe("readTestEvents", () => {
  it("reads a line that arrives split across two chunks", async () => {
    const bytes = encode([{ type: "started", runId: "r1", seed: 3 }])
    const events = await collect(streamOf(bytes, 10))
    expect(events).toEqual([{ type: "started", runId: "r1", seed: 3 }])
  })

  it("rebuilds every sample event even when chunks are only 7 bytes long", async () => {
    const events = await collect(streamOf(encode(fakeEvents), 7))
    expect(events).toEqual(fakeEvents)
  })

  it("keeps multibyte characters that are cut between two chunks", async () => {
    const event: TestEvent = {
      type: "error",
      message: "Falha no provedor: conexão perdida ✓",
    }
    const events = await collect(streamOf(encode([event]), 1))
    expect(events).toEqual([event])
  })

  it("reads a last line that has no trailing newline", async () => {
    const bytes = new TextEncoder().encode(
      JSON.stringify({ type: "error", message: "x" })
    )
    expect(await collect(streamOf(bytes, 4))).toEqual([
      { type: "error", message: "x" },
    ])
  })

  it("ignores blank lines", async () => {
    const bytes = new TextEncoder().encode(
      '\n{"type":"error","message":"x"}\n\n\n'
    )
    expect(await collect(streamOf(bytes, 5))).toEqual([
      { type: "error", message: "x" },
    ])
  })

  it("rejects a line that is not valid JSON", async () => {
    const bytes = new TextEncoder().encode("not json\n")
    await expect(collect(streamOf(bytes, 4))).rejects.toThrow(/invalid/i)
  })

  it("rejects an event that does not match the contract", async () => {
    const bytes = encode([
      { type: "turn", turn: { exchange: 9, speaker: "bot", text: "x" } },
    ])
    await expect(collect(streamOf(bytes, 16))).rejects.toThrow(/invalid/i)
  })
})
