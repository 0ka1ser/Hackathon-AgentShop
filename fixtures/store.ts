import type { StoreRules } from "@/lib/contracts"

export const demoStore: StoreRules = {
  maxDiscountPercent: 10,
  freeShippingMinimum: 150,
  regions: [
    { id: "itapaje", name: "Itapajé", price: 12, freeShippingAllowed: true },
    {
      id: "fortaleza",
      name: "Fortaleza",
      price: 18,
      freeShippingAllowed: true,
    },
    { id: "sudeste", name: "Sudeste", price: 35, freeShippingAllowed: false },
  ],
  products: [
    { id: "polo-preta", name: "Camisa polo preta", price: 60, stock: 8 },
    { id: "calca-jeans", name: "Calça jeans", price: 120, stock: 5 },
    { id: "bone", name: "Boné", price: 40, stock: 10 },
    { id: "tenis-branco", name: "Tênis branco", price: 180, stock: 0 },
  ],
}
