// @vitest-environment node
import { APICallError } from "ai"
import { MockLanguageModelV4 } from "ai/test"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { z } from "zod"

import { createLlm } from "@/lib/llm"

type Generate = MockLanguageModelV4["doGenerate"]

const reply = (text: string): Awaited<ReturnType<Generate>> => ({
  content: [{ type: "text", text }],
  finishReason: { unified: "stop", raw: undefined },
  usage: {
    inputTokens: {
      total: 1,
      noCache: 1,
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: { total: 1, text: 1, reasoning: undefined },
  },
  warnings: [],
})

/** Answers each call with the next item; the last item repeats. */
function model(...answers: (string | Error)[]) {
  let call = 0
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const answer = answers[Math.min(call++, answers.length - 1)]
      if (answer instanceof Error) throw answer
      return reply(answer)
    },
  })
}

const input = { system: "You sell shirts.", prompt: "Hi" }
const down = new Error("provider down")

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe("complete", () => {
  it("answers with the primary provider when it works", async () => {
    const primary = model("hello")
    const fallback = model("unused")

    const { complete } = createLlm({ primary, fallback })

    expect(await complete(input)).toBe("hello")
    expect(primary.doGenerateCalls[0].prompt).toMatchObject([
      { role: "system", content: "You sell shirts." },
      { role: "user", content: [{ type: "text", text: "Hi" }] },
    ])
    expect(primary.doGenerateCalls[0].reasoning).toBe("low")
    expect(fallback.doGenerateCalls).toHaveLength(0)
  })

  it("repeats a failed call once on the primary provider", async () => {
    const primary = model(down, "second try")
    const fallback = model("unused")

    const { complete } = createLlm({ primary, fallback })

    expect(await complete(input)).toBe("second try")
    expect(fallback.doGenerateCalls).toHaveLength(0)
  })

  it("uses the fallback after two failures on the primary (CA10)", async () => {
    const primary = model(down)
    const fallback = model("from fallback")

    const { complete } = createLlm({ primary, fallback })

    expect(await complete(input)).toBe("from fallback")
    expect(primary.doGenerateCalls).toHaveLength(2)
    expect(fallback.doGenerateCalls).toHaveLength(1)
  })

  it("treats an empty answer as a failure", async () => {
    const primary = model("  ")
    const fallback = model("from fallback")

    const { complete } = createLlm({ primary, fallback })

    expect(await complete(input)).toBe("from fallback")
  })

  it("fails with the last cause when both providers fail", async () => {
    const last = new Error("fallback down")
    const { complete } = createLlm({
      primary: model(down),
      fallback: model(last),
    })

    await expect(complete(input)).rejects.toMatchObject({ cause: last })
  })

  it("waits and tries again when the fallback limits the rate (CA10)", async () => {
    const busy = new APICallError({
      message: "Too Many Requests",
      url: "https://fallback.test",
      requestBodyValues: {},
      statusCode: 429,
    })
    const fallback = model(busy, busy, "after the wait")
    const { complete } = createLlm(
      { primary: model(down), fallback },
      { rateLimitWaitMs: 1 }
    )

    expect(await complete(input)).toBe("after the wait")
    expect(fallback.doGenerateCalls).toHaveLength(3)
  })

  it("never logs the keys, even when the provider repeats them", async () => {
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "main-test-key")
    vi.stubEnv("NIM_API_KEY", "spare-test-key")
    const { complete } = createLlm({
      primary: model(new Error("Invalid key: main-test-key")),
      fallback: model(new Error("Invalid key: spare-test-key")),
    })

    await expect(complete(input)).rejects.toThrow()
    const logged = JSON.stringify(vi.mocked(console.warn).mock.calls)
    expect(logged).toContain("Invalid key")
    expect(logged).not.toContain("test-key")
  })

  it("does not try again after a cancellation (CA11)", async () => {
    const controller = new AbortController()
    const primary = new MockLanguageModelV4({
      doGenerate: async () => {
        controller.abort()
        throw down
      },
    })
    const fallback = model("unused")
    const { complete } = createLlm({ primary, fallback })

    await expect(
      complete({ ...input, signal: controller.signal })
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(primary.doGenerateCalls).toHaveLength(1)
    expect(fallback.doGenerateCalls).toHaveLength(0)
  })

  it("makes no call when the signal is already aborted", async () => {
    const primary = model("unused")
    const { complete } = createLlm({ primary, fallback: model("unused") })

    await expect(
      complete({ ...input, signal: AbortSignal.abort() })
    ).rejects.toMatchObject({ name: "AbortError" })
    expect(primary.doGenerateCalls).toHaveLength(0)
  })

  it("moves on when the primary provider hangs", async () => {
    const primary = new MockLanguageModelV4({
      doGenerate: ({ abortSignal }) =>
        new Promise((_, reject) => {
          abortSignal?.addEventListener("abort", () =>
            reject(abortSignal.reason)
          )
        }),
    })
    const fallback = model("from fallback")
    const { complete } = createLlm({ primary, fallback }, { timeoutMs: 10 })

    expect(await complete(input)).toBe("from fallback")
    expect(primary.doGenerateCalls).toHaveLength(2)
  })
})

describe("completeObject", () => {
  const schema = z.object({ value: z.number() })

  it("returns an object that matches the schema", async () => {
    const { completeObject } = createLlm({
      primary: model('{"value":30}'),
      fallback: model("unused"),
    })

    expect(await completeObject({ ...input, schema })).toEqual({ value: 30 })
  })

  it("uses the fallback when the primary breaks the schema twice", async () => {
    const primary = model('{"value":"thirty"}')
    const { completeObject } = createLlm({
      primary,
      fallback: model('{"value":30}'),
    })

    expect(await completeObject({ ...input, schema })).toEqual({ value: 30 })
    expect(primary.doGenerateCalls).toHaveLength(2)
  })
})
