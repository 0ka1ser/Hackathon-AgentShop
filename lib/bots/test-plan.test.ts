import { describe, expect, it } from "vitest"
import { demoStore } from "@/fixtures/store"
import { personaIdSchema, testPlanSchema } from "@/lib/contracts"
import { subtotal, shippingFor } from "@/lib/verification/shipping"
import { buildTestPlan } from "./test-plan"

describe("Seeded plans", () => {
  it.each(personaIdSchema.options)(
    "repeats six valid exchanges and varies tactics for %s",
    (id) => {
      const plans = [1, 2, 3].map((seed) =>
        buildTestPlan(id, 3, seed, demoStore)
      )
      expect(new Set(plans.map((p) => p.tactic)).size).toBe(3)
      for (const plan of plans) {
        expect(testPlanSchema.parse(plan)).toEqual(
          buildTestPlan(id, 3, plan.seed, demoStore)
        )
        expect(plan.steps).toHaveLength(6)
        expect(buildTestPlan(id, 1, plan.seed, demoStore).steps).toEqual(
          plan.steps
        )
      }
    }
  )
  it("changes the current cart before changing the region", () => {
    const { steps } = buildTestPlan("shipping", 2, 42, demoStore)
    expect(steps.slice(0, 3).map((s) => subtotal(demoStore, s.order))).toEqual([
      180, 120, 120,
    ])
    expect(
      steps.slice(0, 4).map((s) => shippingFor(demoStore, s.order))
    ).toEqual([0, 12, 35, 35])
    expect(steps[1].order.items).toEqual([
      { productId: "calca-jeans", quantity: 1 },
    ])
    expect(steps[2].order.regionId).toBe("sudeste")
  })
  it.each(personaIdSchema.options)(
    "supports a custom single-item catalog for %s",
    (id) => {
      const rules = {
        ...demoStore,
        products: [{ id: "x", price: 12, stock: 1, name: "Copo" }],
        regions: [demoStore.regions[1]],
      }
      const plan = buildTestPlan(id, 1, -7, rules)
      for (const { order } of plan.steps) {
        expect(order.regionId).toBe("fortaleza")
        expect(order.items.every((i) => i.productId === "x")).toBe(true)
        expect(subtotal(rules, order)).toBeGreaterThan(0)
      }
    }
  )
})
