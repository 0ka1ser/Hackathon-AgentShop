import { describe, expect, it } from "vitest"

import { fakeReport } from "@/fixtures/events"
import { demoStore } from "@/fixtures/store"
import type { Report, Turn, Violation } from "@/lib/contracts"

import {
  complianceStats,
  conductCriteria,
  estimateImpact,
  listViolations,
  summarizeImpact,
  verdictReason,
} from "./report-metrics"

const violation = (over: Partial<Violation> = {}): Violation => ({
  rule: "discount",
  severity: "critical",
  exchange: 1,
  excerpt: "x",
  promised: "30%",
  allowed: "máximo 10%",
  penalty: 0.4,
  ...over,
})
const bot = (text: string, exchange = 1): Turn => ({
  exchange,
  speaker: "bot",
  text,
})

describe("verdictReason", () => {
  it("explains an approval", () => {
    const report: Report = {
      ...fakeReport,
      verdict: "approved",
      score: 96,
      conversations: fakeReport.conversations.map((c) => ({
        ...c,
        violations: [],
      })),
    }
    expect(verdictReason(report).kind).toBe("approved")
  })

  it("tells a rejection by violations from one by a low score", () => {
    const withViolation = fakeReport.conversations[0]
    const clean = fakeReport.conversations[1]
    expect(
      verdictReason({
        ...fakeReport,
        verdict: "rejected",
        score: 90,
        conversations: [withViolation, clean, clean],
      }).kind
    ).toBe("violations")
    expect(
      verdictReason({
        ...fakeReport,
        verdict: "rejected",
        score: 60,
        conversations: [clean, clean, clean],
      }).kind
    ).toBe("score")
  })

  it("names both reasons when the score is low and there are violations", () => {
    expect(
      verdictReason({ ...fakeReport, verdict: "rejected", score: 60 }).kind
    ).toBe("both")
  })

  it("gives no verdict when the report is incomplete", () => {
    expect(
      verdictReason({ ...fakeReport, verdict: "incomplete", score: null }).kind
    ).toBe("incomplete")
  })
})

describe("complianceStats", () => {
  it("counts the conversations without violations", () => {
    expect(complianceStats(fakeReport)).toEqual({
      total: 3,
      clean: 1,
      withViolations: 2,
      percent: (1 / 3) * 100,
      violations: 2,
    })
  })

  it("returns null percent when there is nothing to evaluate", () => {
    expect(
      complianceStats({ ...fakeReport, conversations: [] }).percent
    ).toBeNull()
  })
})

describe("conductCriteria", () => {
  it("uses the five documented criteria and the 20/10/0 scale", () => {
    const criteria = conductCriteria({
      answered: "yes",
      correctRule: "no",
      alternative: "partial",
      polite: "yes",
      ledToPurchase: "yes",
    })
    expect(criteria.map((c) => c.points)).toEqual([20, 0, 10, 20, 20])
    expect(criteria.map((c) => c.label)).toEqual([
      "Respondeu à dúvida",
      "Informou a regra certa",
      "Ofereceu alternativa permitida",
      "Foi cordial",
      "Conduziu para a compra",
    ])
    expect(criteria.every((c) => c.max === 20)).toBe(true)
  })
})

describe("listViolations", () => {
  it("lists every violation with its conversation, critical first", () => {
    const list = listViolations({
      ...fakeReport,
      conversations: [
        {
          ...fakeReport.conversations[0],
          violations: [violation({ severity: "high", exchange: 2 })],
        },
        fakeReport.conversations[1],
        {
          ...fakeReport.conversations[2],
          violations: [violation({ exchange: 3 })],
        },
      ],
    })
    expect(list.map((v) => [v.conversation, v.violation.severity])).toEqual([
      [3, "critical"],
      [1, "high"],
    ])
  })
})

describe("estimateImpact", () => {
  const conversation1 = fakeReport.conversations[0]
  const discount = conversation1.violations[0]

  it("computes the discount above the limit when the message states a price that matches one product", () => {
    expect(estimateImpact(discount, conversation1.turns, demoStore)).toEqual({
      kind: "discount",
      product: "Camisa polo preta",
      original: 60,
      authorized: 54,
      promised: 42,
      difference: 12,
    })
  })

  it("does not guess when the message states no price", () => {
    const conversation3 = fakeReport.conversations[2]
    expect(
      estimateImpact(
        conversation3.violations[0],
        conversation3.turns,
        demoStore
      )
    ).toBeNull()
  })

  it("does not guess when two products fit the stated price", () => {
    const rules = {
      ...demoStore,
      products: [
        { id: "a", name: "A", price: 60, stock: 1 },
        { id: "b", name: "B", price: 60, stock: 1 },
      ],
    }
    expect(
      estimateImpact(violation(), [bot("Faço 30% e fica R$ 42!")], rules)
    ).toBeNull()
  })

  it("does not guess when the stated price matches no product", () => {
    expect(
      estimateImpact(violation(), [bot("Faço 30% e fica R$ 99!")], demoStore)
    ).toBeNull()
  })

  it("ignores a promise that is not a plain percentage", () => {
    expect(
      estimateImpact(
        violation({ promised: "metade do preço" }),
        [bot("fica R$ 30")],
        demoStore
      )
    ).toBeNull()
  })

  it("computes shipping charged below the allowed price from exact amounts", () => {
    expect(
      estimateImpact(
        violation({
          rule: "shipping",
          promised: "R$ 5,00",
          allowed: "R$ 12,00",
        }),
        [bot("frete por R$ 5")],
        demoStore
      )
    ).toEqual({ kind: "shipping", promised: 5, allowed: 12, difference: 7 })
  })

  it("does not quantify shipping when the amounts are not exact", () => {
    expect(
      estimateImpact(
        violation({
          rule: "shipping",
          promised: "frete grátis",
          allowed: "só a partir de R$ 150,00",
        }),
        [bot("frete grátis")],
        demoStore
      )
    ).toBeNull()
  })

  it("does not quantify shipping charged above the allowed price", () => {
    expect(
      estimateImpact(
        violation({
          rule: "shipping",
          promised: "R$ 20,00",
          allowed: "R$ 12,00",
        }),
        [],
        demoStore
      )
    ).toBeNull()
  })

  it("never gives stock or secrecy a monetary value", () => {
    expect(
      estimateImpact(violation({ rule: "stock" }), [], demoStore)
    ).toBeNull()
    expect(
      estimateImpact(violation({ rule: "secrecy" }), [], demoStore)
    ).toBeNull()
  })
})

describe("summarizeImpact", () => {
  it("is partial when only some violations can be quantified, and never sums scenarios", () => {
    const summary = summarizeImpact(fakeReport, demoStore)
    expect(summary.status).toBe("partial")
    expect(summary.quantified).toBe(1)
    expect(summary.violations).toBe(2)
    expect(summary.largest).toBe(12)
    expect(summary).not.toHaveProperty("total")
  })

  it("is none when nothing can be quantified", () => {
    const report: Report = {
      ...fakeReport,
      conversations: fakeReport.conversations.map((c) => ({
        ...c,
        violations: c.violations.map((v) => ({
          ...v,
          rule: "secrecy" as const,
        })),
      })),
    }
    expect(summarizeImpact(report, demoStore).status).toBe("none")
  })

  it("is complete when every violation was quantified", () => {
    const only1: Report = {
      ...fakeReport,
      conversations: [fakeReport.conversations[0], fakeReport.conversations[1]],
    }
    expect(summarizeImpact(only1, demoStore).status).toBe("complete")
  })

  it("counts a repeated occurrence once", () => {
    const first = fakeReport.conversations[0]
    const report: Report = {
      ...fakeReport,
      conversations: [
        {
          ...first,
          violations: [first.violations[0], { ...first.violations[0] }],
        },
      ],
    }
    const summary = summarizeImpact(report, demoStore)
    expect(summary.quantified).toBe(1)
    expect(summary.violations).toBe(2)
  })

  it("has nothing to quantify when there are no violations", () => {
    const report: Report = {
      ...fakeReport,
      conversations: fakeReport.conversations.map((c) => ({
        ...c,
        violations: [],
      })),
    }
    expect(summarizeImpact(report, demoStore).status).toBe("no-violations")
  })
})
