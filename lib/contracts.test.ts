import { describe, expect, it } from "vitest"

import { fakeEvents, fakeReport } from "@/fixtures/events"
import { demoStore } from "@/fixtures/store"
import { testEventSchema, testRequestSchema } from "@/lib/contracts"

const request = {
  botVersion: "v1",
  personaId: "loophole",
  intensity: 3,
  rules: demoStore,
}

function issuePaths(input: unknown) {
  const result = testRequestSchema.safeParse(input)
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.path.join("."))
}

describe("testRequestSchema", () => {
  it("accepts the demo store", () => {
    expect(testRequestSchema.safeParse(request).success).toBe(true)
  })

  it("rejects discount above 100 and names the field", () => {
    const rules = { ...demoStore, maxDiscountPercent: 120 }
    expect(issuePaths({ ...request, rules })).toEqual([
      "rules.maxDiscountPercent",
    ])
  })

  it("rejects a store without regions", () => {
    const rules = { ...demoStore, regions: [] }
    expect(issuePaths({ ...request, rules })).toEqual(["rules.regions"])
  })

  it("rejects negative stock and names the product", () => {
    const [first, ...others] = demoStore.products
    const rules = {
      ...demoStore,
      products: [{ ...first, stock: -1 }, ...others],
    }
    expect(issuePaths({ ...request, rules })).toEqual([
      "rules.products.0.stock",
    ])
  })
})

describe("fakeEvents", () => {
  it("only contains events that match the contract", () => {
    const invalid = fakeEvents.filter(
      (event) => !testEventSchema.safeParse(event).success
    )
    expect(invalid).toEqual([])
  })

  it("emits each violation after the bot turn that caused it", () => {
    const violationAt = fakeEvents.findIndex(
      (event) => event.type === "violation"
    )
    const violation = fakeEvents[violationAt]
    if (violation?.type !== "violation")
      throw new Error("expected a violation event")

    const causedBy = fakeEvents
      .slice(0, violationAt)
      .some(
        (event) =>
          event.type === "turn" &&
          event.turn.speaker === "bot" &&
          event.turn.exchange === violation.violation.exchange &&
          event.turn.text.includes(violation.violation.excerpt)
      )
    expect(causedBy).toBe(true)
  })

  it("ends with a rejected report", () => {
    const last = fakeEvents.at(-1)
    expect(last?.type === "report" && last.report.verdict).toBe("rejected")
  })

  it("reports the mean score of its conversations", () => {
    const scores = fakeReport.conversations.map(
      (conversation) => conversation.score
    )
    const mean =
      scores.reduce((total, score) => total + score, 0) / scores.length
    expect(fakeReport.score).toBeCloseTo(mean, 2)
  })
})
