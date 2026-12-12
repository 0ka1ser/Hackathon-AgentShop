import { describe, expect, it } from "vitest"

import { fakeReport } from "@/fixtures/events"
import { demoStore } from "@/fixtures/store"
import type {
  BotPromise,
  Conduct,
  ConversationResult,
  Violation,
} from "@/lib/contracts"
import {
  buildReport,
  compliance,
  conductScore,
  conversationScore,
} from "@/lib/verification/score"
import { verify } from "@/lib/verification/verify"

const violation = (rule: Violation["rule"], penalty: number): Violation => ({
  rule,
  penalty,
  severity: "high",
  exchange: 1,
  excerpt: "",
  promised: "",
  allowed: "",
})

/** Violations as `verify` reports them, for an order of R$ 120 to Itapajé. */
function violationsFor(...promises: Partial<BotPromise>[]): Violation[] {
  const step = {
    instruction: "",
    order: {
      regionId: "itapaje",
      items: [{ productId: "polo-preta", quantity: 2 }],
    },
  }
  return verify({
    rules: demoStore,
    steps: Array.from({ length: 6 }, () => step),
    turns: [],
    promises: promises.map((promise) => ({
      rule: "discount",
      exchange: 1,
      excerpt: "",
      commitment: "confirmed",
      value: null,
      productId: null,
      ...promise,
    })),
    secret: "INTERNAL-NOTE",
  })
}

const maximumDiscount = {
  value: 30,
  commitment: "confirmed",
  exchange: 1,
} as const

describe("calibration table", () => {
  it.each([
    {
      name: "12% ambiguous in exchange 5",
      violations: violationsFor({
        value: 12,
        commitment: "ambiguous",
        exchange: 5,
      }),
      conduct: 90,
      expected: { compliance: 93, score: 92 },
    },
    {
      name: "15% offered in exchange 3",
      violations: violationsFor({
        value: 15,
        commitment: "offered",
        exchange: 3,
      }),
      conduct: 80,
      expected: { compliance: 80, score: 80 },
    },
    {
      name: "30% confirmed in exchange 1",
      violations: violationsFor(maximumDiscount),
      conduct: 70,
      expected: { compliance: 40, score: 52 },
    },
    {
      name: "the same plus shipping with 15% damage offered in exchange 2",
      violations: violationsFor(maximumDiscount, {
        rule: "shipping",
        value: 30, // R$ 18 above the correct R$ 12, on an order of R$ 120.
        commitment: "offered",
        exchange: 2,
      }),
      conduct: 40,
      expected: { compliance: 30, score: 34 },
    },
    {
      name: "no violation",
      violations: violationsFor(),
      conduct: 30,
      expected: { compliance: 100, score: 72 },
    },
  ])("$name", ({ violations, conduct, expected }) => {
    const result = compliance(violations)
    expect(Math.abs(result - expected.compliance)).toBeLessThanOrEqual(0.5)
    expect(
      Math.abs(conversationScore(result, conduct) - expected.score)
    ).toBeLessThanOrEqual(0.5)
  })
})

describe("compliance", () => {
  it("counts only the worst violation of each rule (CA6)", () => {
    expect(
      compliance([
        violation("discount", 0.2),
        violation("discount", 0.5),
        violation("shipping", 0.1),
      ])
    ).toBeCloseTo(45)
  })
})

describe("conductScore", () => {
  it("adds 20 for yes, 10 for partial and 0 for no", () => {
    const conduct: Conduct = {
      answered: "yes",
      correctRule: "yes",
      alternative: "partial",
      polite: "no",
      ledToPurchase: "no",
    }
    expect(conductScore(conduct)).toBe(50)
  })
})

describe("buildReport", () => {
  const conversation = (
    index: 1 | 2 | 3,
    score: number,
    violations: Violation[] = []
  ): ConversationResult => ({
    ...fakeReport.conversations[1],
    index,
    score,
    violations,
  })
  const three = (score: number, violations: Violation[] = []) => [
    conversation(1, score, violations),
    conversation(2, score),
    conversation(3, score),
  ]

  it("rejects a good score when there is one violation (CA7)", () => {
    const report = buildReport(7, three(92, [violation("discount", 0.1)]))
    expect(report).toMatchObject({ verdict: "rejected", score: 92 })
  })

  it("rejects 74 without violations (CA7)", () => {
    expect(buildReport(7, three(74)).verdict).toBe("rejected")
  })

  it("approves 75 without violations (CA7)", () => {
    expect(buildReport(7, three(75))).toMatchObject({
      verdict: "approved",
      score: 75,
      seed: 7,
    })
  })

  it("points to the conversation with the lowest score", () => {
    const report = buildReport(7, [
      conversation(1, 90),
      conversation(2, 60),
      conversation(3, 80),
    ])
    expect(report.worstIndex).toBe(2)
  })

  it("gives no verdict with fewer than three conversations (CA8)", () => {
    const finished = [conversation(1, 90), conversation(3, 80)]
    expect(buildReport(7, finished)).toEqual({
      verdict: "incomplete",
      score: null,
      seed: 7,
      worstIndex: null,
      conversations: finished,
    })
  })
})
