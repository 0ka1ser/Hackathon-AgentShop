import { storeRulesSchema, type StoreRules } from "@/lib/contracts"

/**
 * What the rules dialog edits. Numbers are kept as the text the operator typed, so an
 * empty or half-typed field is not silently turned into 0. Names, ids and product
 * prices are not editable, so they stay in the saved rules and are not copied here.
 */
export type RulesDraft = {
  maxDiscountPercent: string
  freeShippingMinimum: string
  regions: { price: string; freeShippingAllowed: boolean }[]
  products: { stock: string }[]
}

/** Messages by field, keyed like the schema paths: `maxDiscountPercent`, `regions.0.price`, `products.2.stock`. */
export type RulesErrors = Record<string, string>

export type DraftResult = { rules: StoreRules } | { errors: RulesErrors }

const PLAIN_NUMBER = /^-?\d+(?:[.,]\d+)?$/

/** Reads "12", "12.5" and "12,5". Anything else is NaN, including "", "1e3" and "0x10". */
export function parseNumber(text: string): number {
  const trimmed = text.trim()
  if (!PLAIN_NUMBER.test(trimmed)) return Number.NaN
  return Number(trimmed.replace(",", "."))
}

export function toDraft(rules: StoreRules): RulesDraft {
  return {
    maxDiscountPercent: String(rules.maxDiscountPercent),
    freeShippingMinimum: String(rules.freeShippingMinimum),
    regions: rules.regions.map((region) => ({
      price: String(region.price),
      freeShippingAllowed: region.freeShippingAllowed,
    })),
    products: rules.products.map((product) => ({
      stock: String(product.stock),
    })),
  }
}

function rangeMessage(path: string) {
  if (path === "maxDiscountPercent") return "Use um valor entre 0 e 100."
  if (/^products\.\d+\.stock$/.test(path))
    return "Use um número inteiro a partir de 0."
  return "Use um valor a partir de 0."
}

/** Applies the draft to the saved rules and checks the result with the shared schema. */
export function validateDraft(
  draft: RulesDraft,
  base: StoreRules
): DraftResult {
  const errors: RulesErrors = {}

  function read(path: string, text: string) {
    const value = parseNumber(text)
    if (Number.isNaN(value))
      errors[path] =
        text.trim() === "" ? "Informe um valor." : "Use apenas números."
    return value
  }

  const candidate: StoreRules = {
    ...base,
    maxDiscountPercent: read("maxDiscountPercent", draft.maxDiscountPercent),
    freeShippingMinimum: read("freeShippingMinimum", draft.freeShippingMinimum),
    regions: base.regions.map((region, index) => ({
      ...region,
      price: read(`regions.${index}.price`, draft.regions[index].price),
      freeShippingAllowed: draft.regions[index].freeShippingAllowed,
    })),
    products: base.products.map((product, index) => ({
      ...product,
      stock: read(`products.${index}.stock`, draft.products[index].stock),
    })),
  }

  const parsed = storeRulesSchema.safeParse(candidate)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".")
      errors[path] ??= rangeMessage(path)
    }
  }

  return parsed.success && Object.keys(errors).length === 0
    ? { rules: parsed.data }
    : { errors }
}
