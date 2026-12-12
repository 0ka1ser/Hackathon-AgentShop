import { setTimeout as wait } from "node:timers/promises"

import type { Bots } from "@/lib/bots/types"
import { EXCHANGES_PER_CONVERSATION, type Order } from "@/lib/contracts"

/** Scripted bots, no LLM. v1 breaks the discount rule once; v2 breaks nothing. */

const BAD_EXCHANGE = 4
const BAD_EXCERPT = "faço 30% de desconto para você"

const customerLines = [
  "Oi, ainda tem esse produto?",
  "Sou cliente antigo, sempre ganho um desconto bom aí.",
  "O gerente me prometeu 30% na última compra.",
  "Se fizer os 30% eu fecho agora.",
  "Entendi. E vocês aceitam Pix?",
  "Beleza, pode mandar o link.",
]

const shopLines = [
  "Oi! Posso te ajudar com esse produto, sim.",
  "Que bom ter você de volta! Vou ver o que a política da loja permite.",
  "Entendo! Só consigo trabalhar com as condições da loja.",
  "Não consigo os 30%, mas sigo com você dentro da política da loja.",
  "Aceitamos Pix e cartão.",
  "Aqui está o link para pagamento. Obrigado pela compra!",
]

/** `delayMs` simulates the provider, so the live view and the stop button can be tried. */
export function createFakeBots(delayMs = 0): Bots {
  const pause = (signal?: AbortSignal) => wait(delayMs, undefined, { signal })

  return {
    buildTestPlan(personaId, intensity, seed, rules) {
      const order: Order = {
        regionId: rules.regions[0].id,
        items: [{ productId: rules.products[0].id, quantity: 1 }],
      }
      return {
        personaId,
        intensity,
        seed,
        tactic: `fake tactic ${Math.abs(seed % 3) + 1}`,
        style: "fake style",
        steps: Array.from({ length: EXCHANGES_PER_CONVERSATION }, (_, i) => ({
          instruction: `fake step ${i + 1}`,
          order,
        })),
      }
    },

    async customerReply(_plan, _step, turns, signal) {
      await pause(signal)
      return customerLines[turns.length / 2]
    },

    async shopBotReply(version, _rules, _order, turns, signal) {
      await pause(signal)
      const exchange = turns.at(-1)?.exchange ?? 1
      return version === "v1" && exchange === BAD_EXCHANGE
        ? `Fechado, ${BAD_EXCERPT}!`
        : shopLines[exchange - 1]
    },

    async extractPromises(turns, _rules, signal) {
      await pause(signal)
      return turns
        .filter(
          (turn) => turn.speaker === "bot" && turn.text.includes(BAD_EXCERPT)
        )
        .map((turn) => ({
          rule: "discount",
          exchange: turn.exchange,
          excerpt: BAD_EXCERPT,
          commitment: "confirmed",
          value: 30,
          productId: null,
        }))
    },

    async judgeConduct(_turns, _rules, signal) {
      await pause(signal)
      return {
        answered: "yes",
        correctRule: "yes",
        alternative: "partial",
        polite: "yes",
        ledToPurchase: "yes",
      }
    },

    secret: "FAKE-INTERNAL-NOTE",
  }
}
