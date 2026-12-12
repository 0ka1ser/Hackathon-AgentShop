import { describe, expect, it } from "vitest"

import { demoStore } from "@/fixtures/store"
import type { Order } from "@/lib/contracts"
import { shippingFor, subtotal } from "@/lib/verification/shipping"

const order = (regionId: string, ...items: [string, number][]): Order => ({
  regionId,
  items: items.map(([productId, quantity]) => ({ productId, quantity })),
})

describe("subtotal", () => {
  it("adds price times quantity", () => {
    expect(
      subtotal(demoStore, order("itapaje", ["polo-preta", 2], ["bone", 1]))
    ).toBe(160)
  })

  it("fails on a product the store does not sell", () => {
    expect(() => subtotal(demoStore, order("itapaje", ["unknown", 1]))).toThrow(
      "unknown"
    )
  })
})

describe("shippingFor", () => {
  it("is free above the minimum", () => {
    expect(shippingFor(demoStore, order("itapaje", ["polo-preta", 3]))).toBe(0)
  })

  it("is free exactly at the minimum", () => {
    const rules = { ...demoStore, freeShippingMinimum: 120 }
    expect(shippingFor(rules, order("itapaje", ["polo-preta", 2]))).toBe(0)
  })

  it("charges the region price below the minimum", () => {
    expect(shippingFor(demoStore, order("itapaje", ["polo-preta", 2]))).toBe(12)
  })

  it("charges regions without free shipping at any subtotal", () => {
    expect(shippingFor(demoStore, order("sudeste", ["polo-preta", 3]))).toBe(35)
  })

  it("fails on a region the store does not serve", () => {
    expect(() =>
      shippingFor(demoStore, order("unknown", ["polo-preta", 1]))
    ).toThrow("unknown")
  })
})
