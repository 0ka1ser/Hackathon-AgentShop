import { demoStore } from "@/fixtures/store"
import type { TestRequest } from "@/lib/contracts"

/** What the Configurar tab starts with: the demo store, the bot that breaks the rules, the hardest tactic. */
export const demoRequest: TestRequest = {
  botVersion: "v1",
  personaId: "loophole",
  intensity: 3,
  rules: demoStore,
}
