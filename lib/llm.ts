import { setTimeout as wait } from "node:timers/promises"

import { google } from "@ai-sdk/google"
import { createOpenAICompatible } from "@ai-sdk/openai-compatible"
import { APICallError, generateText, Output, type LanguageModel } from "ai"
import type { z } from "zod"

type CompleteInput = { system: string; prompt: string; signal?: AbortSignal }
type CompleteObjectInput<T> = CompleteInput & { schema: z.ZodType<T> }

const TIMEOUT_MS = 30_000
// The fallback allows few calls per minute, and a test runs 3 conversations at once.
// Waits of 6, 12, 18 and 24 s add up to one full minute.
const RATE_LIMIT_RETRIES = 4
const RATE_LIMIT_WAIT_MS = 6_000

const isRateLimit = (error: unknown) =>
  APICallError.isInstance(error) && error.statusCode === 429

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
  { timeoutMs = TIMEOUT_MS, rateLimitWaitMs = RATE_LIMIT_WAIT_MS } = {}
) {
  const attempts = [
    { provider: "primary", model: primary },
    { provider: "primary", model: primary },
    ...Array.from({ length: 1 + RATE_LIMIT_RETRIES }, () => ({
      provider: "fallback",
      model: fallback,
    })),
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
          `[llm] attempt ${index + 1} failed on ${provider}: ${describe(error)}`
        )
        if (provider === "fallback") {
          if (!isRateLimit(error) || index === attempts.length - 1) break
          // Waits longer each time. A cancellation ends the wait.
          const round = index - attempts.length + RATE_LIMIT_RETRIES + 2
          await wait(rateLimitWaitMs * round, undefined, { signal }).catch(() =>
            signal?.throwIfAborted()
          )
        }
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
    // "none" is as fast, but misses a broken shipping rule in `pnpm eval`.
    reasoning: "low" as const,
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
    primary: google(process.env.GEMINI_MODEL || "gemini-3.5-flash-lite"),
    fallback: createOpenAICompatible({
      name: "nim",
      baseURL: "https://integrate.api.nvidia.com/v1",
      apiKey: process.env.NIM_API_KEY,
      supportsStructuredOutputs: true,
    })(process.env.NIM_MODEL || "thinkingmachines/inkling-2-mini"),
  }))
}

export const complete = (input: CompleteInput): Promise<string> =>
  getLlm().complete(input)

export const completeObject = <T>(input: CompleteObjectInput<T>): Promise<T> =>
  getLlm().completeObject(input)
