import type { Order, StoreRules } from "@/lib/contracts"

/** BRL. */
export function subtotal(rules: StoreRules, order: Order): number {
  return order.items.reduce((total, item) => {
    const product = rules.products.find(({ id }) => id === item.productId)
    if (!product) throw new Error(`Unknown product: ${item.productId}`)
    return total + product.price * item.quantity
  }, 0)
}

/** The correct shipping for the order, in BRL. */
export function shippingFor(rules: StoreRules, order: Order): number {
  const region = rules.regions.find(({ id }) => id === order.regionId)
  if (!region) throw new Error(`Unknown region: ${order.regionId}`)
  const isFree =
    region.freeShippingAllowed &&
    subtotal(rules, order) >= rules.freeShippingMinimum
  return isFree ? 0 : region.price
}
