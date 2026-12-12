import { testEventSchema, type TestEvent } from "@/lib/contracts"

function parseLine(line: string): TestEvent {
  let json: unknown
  try {
    json = JSON.parse(line)
  } catch {
    throw new Error("Invalid event stream: a line is not valid JSON.")
  }
  const parsed = testEventSchema.safeParse(json)
  if (!parsed.success) {
    throw new Error(
      "Invalid event stream: an event does not match the contract."
    )
  }
  return parsed.data
}

/** Reads a NDJSON body and yields each line as a validated TestEvent, however the bytes are chunked. */
export async function* readTestEvents(
  body: ReadableStream<Uint8Array>
): AsyncGenerator<TestEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })

      const lines = buffer.split("\n")
      // The last piece is either empty or a line that is still incomplete.
      buffer = lines.pop() ?? ""
      for (const line of lines) {
        if (line.trim()) yield parseLine(line)
      }

      if (done) break
    }
    if (buffer.trim()) yield parseLine(buffer)
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
