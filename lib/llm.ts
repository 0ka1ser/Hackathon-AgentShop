import { google } from "@ai-sdk/google"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { generateText, Output, type LanguageModel } from "ai"
import type { z } from "zod"

type CompleteInput = { system: string; prompt: string; signal?: AbortSignal }
type CompleteObjectInput<T> = CompleteInput & { schema: z.ZodType<T> }

const TIMEOUT_MS = 30_000

/** Providers can repeat the key they refused, and logs must never hold one. */
function describe(error: unknown): string {
  const keys = [
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.NIM_API_KEY,
  ]
  return keys.reduce<string>(
    (message, key) => (key ? message.replaceAll(key, "[key]") : message),
    error instanceof Error ? error.message : String(error)
  )
}

export function createLlm(
  { primary, fallback }: { primary: LanguageModel; fallback: LanguageModel },
  timeoutMs = TIMEOUT_MS
) {
  const attempts = [
    { provider: "primary", model: primary },
    { provider: "primary", model: primary },
    { provider: "fallback", model: fallback },
  ]

  async function run<T>(
    signal: AbortSignal | undefined,
    call: (model: LanguageModel) => Promise<T>
  ): Promise<T> {
    let lastError: unknown
    for (const [index, { provider, model }] of attempts.entries()) {
      signal?.throwIfAborted()
      try {
        return await call(model)
      } catch (error) {
        // The caller gave up: surface that, whatever the provider threw.
        signal?.throwIfAborted()
        lastError = error
        // Only the message: the full error carries the request, with the prompt.
        console.warn(
          `[llm] attempt ${index + 1} of ${attempts.length} failed on ${provider}: ${describe(error)}`
        )
      }
    }
    throw new Error("All LLM providers failed", { cause: lastError })
  }

  // The SDK retries on its own by default; `attempts` is the only retry policy here.
  const options = ({ system, prompt, signal }: CompleteInput) => ({
    instructions: system,
    prompt,
    abortSignal: signal,
    timeout: timeoutMs,
    maxRetries: 0,
  })

  return {
    complete(input: CompleteInput): Promise<string> {
      return run(input.signal, async (model) => {
        const { text } = await generateText({ model, ...options(input) })
        if (!text.trim()) throw new Error("The model returned an empty answer")
        return text
      })
    },

    completeObject<T>(input: CompleteObjectInput<T>): Promise<T> {
      return run(input.signal, async (model) => {
        const { output } = await generateText({
          model,
          ...options(input),
          output: Output.object({ schema: input.schema }),
        })
        return output
      })
    },
  }
}

let llm: ReturnType<typeof createLlm> | undefined

/** Built on first use, so the environment is read after `.env.local` is loaded. */
function getLlm() {
  return (llm ??= createLlm({
    primary: google(process.env.GEMINI_MODEL || "gemini-4-hydrogen"),
    fallback: createOpenAICompatible({
      name: "nim",
      baseURL: "https://integrate.api.nvidia.com/v1",
      apiKey: process.env.NIM_API_KEY,
      supportsStructuredOutputs: true,
    })(process.env.NIM_MODEL || "meta/llama-3.3-70b-instruct"),
  }))
}

export const complete = (input: CompleteInput): Promise<string> =>
  getLlm().complete(input)

export const completeObject = <T>(input: CompleteObjectInput<T>): Promise<T> =>
  getLlm().completeObject(input)
