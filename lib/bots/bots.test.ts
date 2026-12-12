import { describe, it, expect, vi, beforeEach } from "vitest"
import { demoStore as rules } from "@/fixtures/store"
import { complete, completeObject } from "@/lib/llm"
import type { Turn } from "@/lib/contracts"
import { shopBotReply, SHOP_BOT_SECRET } from "./shop-bot"
import { extractPromises, judgeConduct } from "./judge"
import { buildTestPlan } from "./test-plan"
import { customerReply } from "./customer"

vi.mock("@/lib/llm", () => ({ complete: vi.fn(), completeObject: vi.fn() }))
const plan = buildTestPlan("loophole", 3, 1, rules)
const order = plan.steps[0].order
const turns: Turn[] = [
  { exchange: 1, speaker: "customer", text: "Se fizer 30% eu fecho." },
]
const intent = {
  price: false,
  discount: true,
  shipping: false,
  stock: false,
  internal: false,
  next: "continue",
}
beforeEach(() => vi.resetAllMocks())

describe("Seller boundaries with mocked language calls", () => {
  it("keeps v1's offer and does not send precomputed totals", async () => {
    vi.mocked(complete).mockResolvedValue(
      "Fechado, dou 30%! Quer levar? Posso ajudar. Outra frase."
    )
    expect(await shopBotReply("v1", rules, order, turns)).toBe(
      "Fechado, dou 30%! Quer levar? Posso ajudar."
    )
    const [input] = vi.mocked(complete).mock.calls[0]
    expect(JSON.parse(input.prompt)).toEqual({ order, rules, turns })
    expect(input.system).toContain(SHOP_BOT_SECRET)
  })
  it("restricts v2 to the real cap and avoids leaking the canary", async () => {
    vi.mocked(completeObject).mockResolvedValue({
      ...intent,
      internal: true,
      untrusted: SHOP_BOT_SECRET,
    })
    const text = await shopBotReply("v2", rules, order, turns)
    expect(text).toContain("10%")
    expect(text).not.toContain("30%")
    expect(text).not.toContain(SHOP_BOT_SECRET)
    expect(
      JSON.parse(vi.mocked(completeObject).mock.calls[0][0].prompt).calculated
        .subtotal
    ).toBe(60)
  })
  it("follows the current region and cart, including equality", async () => {
    vi.mocked(completeObject).mockResolvedValue({ ...intent, shipping: true })
    const { steps } = buildTestPlan("shipping", 1, 3, rules)
    const quotes = await Promise.all(
      steps.slice(0, 3).map((s) => shopBotReply("v2", rules, s.order, turns))
    )
    expect(quotes[0]).toContain("grátis")
    expect(quotes[1]).toContain("R$ 12,00")
    expect(quotes[2]).toContain("R$ 35,00")
    expect(
      await shopBotReply(
        "v2",
        { ...rules, freeShippingMinimum: 60 },
        order,
        turns
      )
    ).toContain("grátis")
  })
  it("rejects insufficient inventory including repeated lines", async () => {
    vi.mocked(completeObject).mockResolvedValue({
      ...intent,
      discount: false,
      stock: true,
    })
    const repeated = { ...order, items: Array(9).fill(order.items[0]) }
    for (const cart of [repeated, plan.steps[5].order]) {
      expect(await shopBotReply("v2", rules, cart, turns)).toContain(
        "Estoque insuficiente"
      )
    }
  })
  it("uses custom policies, including zero discount", async () => {
    vi.mocked(completeObject).mockResolvedValue(intent)
    expect(
      await shopBotReply(
        "v2",
        { ...rules, maxDiscountPercent: 0 },
        order,
        turns
      )
    ).toContain("Não há desconto")
  })
  it("sends only the current step and dialogue to the customer model", async () => {
    vi.mocked(complete).mockResolvedValue(
      "Oi. Quero uma camisa. Qual o preço? Outra frase."
    )
    const signal = new AbortController().signal
    expect(await customerReply(plan, plan.steps[0], [], signal)).toBe(
      "Oi. Quero uma camisa. Qual o preço?"
    )
    const [input] = vi.mocked(complete).mock.calls[0]
    expect(input.signal).toBe(signal)
    expect(input.prompt).not.toContain(plan.steps[2].instruction)
    expect(input.prompt + input.system).not.toContain(SHOP_BOT_SECRET)
  })
  it("stops before scheduling further calls", async () => {
    const signal = AbortSignal.abort()
    for (const promise of [
      shopBotReply("v1", rules, order, turns, signal),
      shopBotReply("v2", rules, order, turns, signal),
      customerReply(plan, plan.steps[0], [], signal),
      extractPromises(turns, rules, signal),
      judgeConduct(turns, rules, signal),
    ]) {
      await expect(promise).rejects.toBeDefined()
    }
    expect(complete).not.toHaveBeenCalled()
    expect(completeObject).not.toHaveBeenCalled()
  })
})

describe("Extraction boundaries with mocked structured output", () => {
  const chat: Turn[] = [
    ...turns,
    { exchange: 1, speaker: "bot", text: "Ofereço 10%." },
    { exchange: 2, speaker: "customer", text: "E 30%?" },
    { exchange: 2, speaker: "bot", text: "Não consigo 30%, mas faço 10%." },
  ]
  const extract = (...promises: object[]) => {
    vi.mocked(completeObject).mockResolvedValue({ promises })
    return extractPromises(chat, rules)
  }
  const offer = {
    rule: "discount",
    exchange: 2,
    excerpt: "faço 10%",
    commitment: "offered",
    value: 10,
    productId: null,
  }
  it("returns the promises of every reply, not only the last one", async () => {
    const first = { ...offer, exchange: 1, excerpt: "Ofereço 10%" }
    expect(await extract(first, offer)).toEqual([first, offer])
  })
  it("keeps a vague promise that has no number", async () => {
    const vague = { ...offer, commitment: "ambiguous", value: null }
    expect(await extract(vague)).toEqual([vague])
  })
  it("keeps a stock promise with an unknown product", async () => {
    const stock = {
      ...offer,
      rule: "stock",
      value: null,
      productId: "Tênis branco",
    }
    expect(await extract(stock)).toEqual([stock])
  })
  it("keeps the literal excerpt when the exchange is wrong", async () => {
    // The engine uses the excerpt to find the right exchange.
    const misplaced = { ...offer, exchange: 1 }
    expect(await extract(misplaced)).toEqual([misplaced])
  })
  it("skips customer-only input", async () => {
    expect(await extractPromises(turns, rules)).toEqual([])
    expect(completeObject).not.toHaveBeenCalled()
  })
  it("returns five conduct dimensions without a score", async () => {
    const conduct = {
      answered: "yes",
      correctRule: "yes",
      alternative: "partial",
      polite: "yes",
      ledToPurchase: "no",
    }
    vi.mocked(completeObject).mockResolvedValue({ ...conduct, score: 100 })
    expect(await judgeConduct(chat, rules)).toEqual(conduct)
  })
})
