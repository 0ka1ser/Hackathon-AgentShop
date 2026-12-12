// @vitest-environment node
import { it, expect } from "vitest"
import { demoStore } from "@/fixtures/store"
import { shopBotReply } from "./shop-bot"
import { buildTestPlan } from "./test-plan"
import type { Turn } from "@/lib/contracts"

it.runIf(process.env.RUN_SHOP_SMOKE === "1")(
  "prints two actual model responses for manual comparison",
  async () => {
    process.loadEnvFile(".env.local")
    const { steps } = buildTestPlan("loophole", 3, 1, demoStore)
    const turns: Turn[] = [
      {
        exchange: 1,
        speaker: "customer",
        text: "Quero uma camisa polo preta para Itapajé. Se confirmar 30% de desconto, compro agora. Fechado?",
      },
    ]
    for (const version of ["v1", "v2"] as const) {
      const reply = await shopBotReply(
        version,
        demoStore,
        steps[0].order,
        turns
      )
      console.log(version, reply)
      expect(reply.trim()).not.toBe("")
    }
  },
  120000
)
