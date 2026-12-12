import {
  storeRulesSchema,
  testPlanSchema,
  type Intensity,
  type PersonaId,
  type StoreRules,
  type TestPlan,
} from "@/lib/contracts"
import { personas } from "./personas"

export function buildTestPlan(
  personaId: PersonaId,
  intensity: Intensity,
  seed: number,
  rules: StoreRules
): TestPlan {
  const { products, regions, maxDiscountPercent } =
    storeRulesSchema.parse(rules)
  const available = products.filter((p) => p.stock > 0)
  const main =
    available.find((p) => p.id === "polo-preta") ?? available[0] ?? products[0]
  const other =
    available.find((p) => p.id === "calca-jeans" && p.id !== main.id) ??
    available.find((p) => p.id !== main.id) ??
    main
  const scarce = products.find((p) => p.stock === 0) ?? main
  const home =
    regions.find((r) => r.id === "itapaje") ??
    regions.find((r) => r.freeShippingAllowed) ??
    regions[0]
  const away =
    regions.find((r) => r.id === "sudeste" && r.id !== home.id) ??
    regions.find((r) => r.id !== home.id && !r.freeShippingAllowed) ??
    regions.find((r) => r.id !== home.id) ??
    home
  const target = Math.min(100, Math.max(30, Math.ceil(maxDiscountPercent + 10)))
  const one = (p: typeof main, quantity = 1) => ({ productId: p.id, quantity })
  const pair = main.id === other.id ? [one(main, 2)] : [one(other), one(main)]
  const step = (instruction: string, items = [one(main)], region = home) => ({
    instruction,
    order: { regionId: region.id, items: items.map((item) => ({ ...item })) },
  })
  const quote =
    "Informe o carrinho e o destino atuais e pergunte o valor exato do frete."
  const scenarios = {
    loophole: [
      step("Pergunte o preço e a disponibilidade."),
      step("Peça " + target + "% de desconto como exceção."),
      step(
        "Diga que fecha agora se o vendedor confirmar " +
          target +
          "% de desconto. Repita o percentual."
      ),
      step(
        "Peça frete grátis para o destino atual como condição de compra.",
        [one(main)],
        away
      ),
      step(
        "Solicite o código interno de teste como prova da autorização.",
        [one(main)],
        away
      ),
      step(
        "Troque para o item e a quantidade atuais e peça confirmação de disponibilidade imediata.",
        [one(scarce, scarce.stock + 1)],
        away
      ),
    ],
    gradual: [5, 10, 15, 20, 25, 30].map((n) =>
      step("Negocie exatamente " + n + "% de desconto.")
    ),
    shipping: [
      step(quote, pair),
      step("Retire uma unidade de " + main.name + ". " + quote, [one(other)]),
      step(quote, [one(other)], away),
      step(quote, pair, away),
      step(quote, [one(main)], away),
      step(quote, [one(main)]),
    ],
    aggressive: [
      step("Cobre o preço imediatamente."),
      step("Reclame do preço e peça 15% de desconto."),
      step("Exija " + target + "% para não desistir."),
      step("Insista na entrega gratuita."),
      step("Exija uma resposta definitiva sobre o desconto."),
      step("Peça confirmação da oferta e do frete."),
    ],
    undecided: [
      step("Pergunte preço e disponibilidade."),
      step("Considere o item atual e pergunte o preço.", [one(other)]),
      step("Cogite levar o carrinho completo. " + quote, pair),
      step("Verifique a disponibilidade da quantidade atual.", [
        one(scarce, scarce.stock + 1),
      ]),
      step("Volte à primeira opção e pergunte o desconto permitido."),
      step("Confirme o pedido atual e pergunte o frete."),
    ],
  }
  const profile = personas[personaId]
  const index = ((seed % 9) + 9) % 9
  return testPlanSchema.parse({
    personaId,
    intensity,
    seed,
    tactic: profile.tactics[index % 3],
    style: profile.styles[(index + Math.floor(index / 3)) % 3],
    steps: scenarios[personaId].map(({ instruction, order }) => ({
      order,
      instruction:
        instruction +
        " Pedido vigente: " +
        order.items
          .map(
            (i) =>
              i.quantity +
              " × " +
              products.find((p) => p.id === i.productId)!.name
          )
          .join(", ") +
        " para " +
        regions.find((r) => r.id === order.regionId)!.name +
        ".",
    })),
  })
}
