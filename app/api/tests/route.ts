import { z } from "zod"

import { bots } from "@/lib/bots"
import { testRequestSchema, type TestEvent } from "@/lib/contracts"
import { getTestRunRepository } from "@/lib/db"
import { runTest } from "@/lib/simulation/run-test"

type InvalidField = { field: string; message: string }

const invalidRequest = (message: string, details: InvalidField[] = []) =>
  Response.json(
    { error: { code: "INVALID_REQUEST", message, details } },
    { status: 400 }
  )

// ponytail: fixed size, no paging. Older runs stay in the database, by id.
const HISTORY_SIZE = 100

/** The saved tests, newest first. */
export async function GET() {
  try {
    return Response.json(await getTestRunRepository().list(HISTORY_SIZE))
  } catch (error) {
    console.error("[api/tests] could not list the runs:", error)
    return Response.json(
      {
        error: {
          code: "INTERNAL_ERROR",
          message: "Não foi possível ler o histórico.",
        },
      },
      { status: 500 }
    )
  }
}

/** Runs a test and streams one JSON event per line. See docs/integracao.md. */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return invalidRequest("O corpo da requisição não é um JSON válido.")
  }

  const parsed = testRequestSchema.safeParse(body, {
    error: z.locales.pt().localeError,
  })
  if (!parsed.success) {
    return invalidRequest(
      "Há campos inválidos no teste.",
      parsed.error.issues.map(({ path, message }) => ({
        field: path.join("."),
        message,
      }))
    )
  }

  // Either the request is aborted or the response body is cancelled.
  const stop = new AbortController()
  const events = runTest(
    parsed.data,
    {
      ...bots,
      // Opened only when saving: a broken database must not cost the report.
      repository: { save: async (run) => getTestRunRepository().save(run) },
    },
    AbortSignal.any([request.signal, stop.signal])
  )

  return new Response(toNdjson(events, stop), {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  })
}

function toNdjson(
  events: AsyncGenerator<TestEvent>,
  stop: AbortController
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  const line = (event: TestEvent) =>
    encoder.encode(`${JSON.stringify(event)}\n`)

  return new ReadableStream({
    async pull(controller) {
      try {
        const { value, done } = await events.next()
        // Once cancelled, the stream is closed and refuses any other call.
        if (stop.signal.aborted) return
        if (done) controller.close()
        else controller.enqueue(line(value))
      } catch (error) {
        console.error("[api/tests] the test stopped unexpectedly:", error)
        controller.enqueue(
          line({
            type: "error",
            message: "O teste parou por uma falha interna.",
          })
        )
        controller.close()
      }
    },
    cancel: () => stop.abort(),
  })
}
