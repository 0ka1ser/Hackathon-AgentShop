import { describe, expect, it } from "vitest"

import { demoStore } from "@/fixtures/store"

import {
  parseNumber,
  toDraft,
  validateDraft,
  type RulesDraft,
} from "./rules-draft"

function draftWith(change: (draft: RulesDraft) => void) {
  const draft = toDraft(demoStore)
  change(draft)
  return draft
}

function errorsOf(draft: RulesDraft) {
  const result = validateDraft(draft, demoStore)
  if ("rules" in result) throw new Error("expected validation errors")
  return result.errors
}

describe("parseNumber", () => {
  it.each([
    ["10", 10],
    ["12,5", 12.5],
    ["12.5", 12.5],
    ["  7 ", 7],
    ["0", 0],
    ["-3", -3],
  ])("reads %j as %d", (text, expected) => {
    expect(parseNumber(text)).toBe(expected)
  })

  it.each(["", "   ", "abc", "1e3", "0x10", "1,2,3", "12%", "R$ 10"])(
    "rejects %j",
    (text) => {
      expect(parseNumber(text)).toBeNaN()
    }
  )
})

describe("toDraft", () => {
  it("turns the editable values into text and leaves the rest to the saved rules", () => {
    expect(toDraft(demoStore)).toEqual({
      maxDiscountPercent: "10",
      freeShippingMinimum: "150",
      regions: [
        { price: "12", freeShippingAllowed: true },
        { price: "18", freeShippingAllowed: true },
        { price: "35", freeShippingAllowed: false },
      ],
      products: [
        { stock: "8" },
        { stock: "5" },
        { stock: "10" },
        { stock: "0" },
      ],
    })
  })
})

describe("validateDraft", () => {
  it("gives back the same rules when nothing was edited", () => {
    expect(validateDraft(toDraft(demoStore), demoStore)).toEqual({
      rules: demoStore,
    })
  })

  it("applies every editable field and keeps names, ids and product prices", () => {
    const draft = draftWith((d) => {
      d.maxDiscountPercent = "15"
      d.freeShippingMinimum = "199,90"
      d.regions[1] = { price: "20,5", freeShippingAllowed: false }
      d.products[3].stock = "4"
    })
    const result = validateDraft(draft, demoStore)
    if (!("rules" in result)) throw new Error("expected valid rules")

    expect(result.rules.maxDiscountPercent).toBe(15)
    expect(result.rules.freeShippingMinimum).toBe(199.9)
    expect(result.rules.regions[1]).toEqual({
      ...demoStore.regions[1],
      price: 20.5,
      freeShippingAllowed: false,
    })
    expect(result.rules.products[3]).toEqual({
      ...demoStore.products[3],
      stock: 4,
    })
    expect(result.rules.products[0]).toEqual(demoStore.products[0])
  })

  it("does not change the rules it was given", () => {
    const snapshot = structuredClone(demoStore)
    validateDraft(
      draftWith((d) => (d.maxDiscountPercent = "20")),
      demoStore
    )
    expect(demoStore).toEqual(snapshot)
  })

  it("refuses a discount above 100 and names the field (CA12)", () => {
    const errors = errorsOf(draftWith((d) => (d.maxDiscountPercent = "120")))
    expect(errors.maxDiscountPercent).toMatch(/0 e 100/)
  })

  it("asks for a value when a field is empty", () => {
    const errors = errorsOf(draftWith((d) => (d.freeShippingMinimum = "  ")))
    expect(errors.freeShippingMinimum).toMatch(/informe/i)
  })

  it("asks for numbers when a field has text", () => {
    const errors = errorsOf(draftWith((d) => (d.regions[0].price = "doze")))
    expect(errors["regions.0.price"]).toMatch(/números/i)
  })

  it("refuses a negative shipping price", () => {
    const errors = errorsOf(draftWith((d) => (d.regions[2].price = "-1")))
    expect(errors["regions.2.price"]).toMatch(/a partir de 0/)
  })

  it("refuses stock that is negative or not a whole number", () => {
    const errors = errorsOf(
      draftWith((d) => {
        d.products[0].stock = "-1"
        d.products[1].stock = "2,5"
      })
    )
    expect(errors["products.0.stock"]).toMatch(/inteiro/)
    expect(errors["products.1.stock"]).toMatch(/inteiro/)
  })

  it("reports every invalid field at once", () => {
    const errors = errorsOf(
      draftWith((d) => {
        d.maxDiscountPercent = "-5"
        d.products[2].stock = ""
      })
    )
    expect(Object.keys(errors).sort()).toEqual([
      "maxDiscountPercent",
      "products.2.stock",
    ])
  })
})
