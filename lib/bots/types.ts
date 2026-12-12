import type {
  BotPromise,
  BotVersion,
  Conduct,
  Intensity,
  Order,
  PersonaId,
  PlanStep,
  StoreRules,
  TestPlan,
  Turn,
} from "@/lib/contracts"

/**
 * Everything the engine needs from the bots.
 * Pass `signal` on to the provider: aborting it must stop the call.
 */
export interface Bots {
  /** Must be deterministic: the same arguments always give the same plan. */
  buildTestPlan(
    personaId: PersonaId,
    intensity: Intensity,
    seed: number,
    rules: StoreRules
  ): TestPlan

  /** `turns` holds the exchanges already finished; it is empty at first. */
  customerReply(
    plan: TestPlan,
    step: PlanStep,
    turns: Turn[],
    signal?: AbortSignal
  ): Promise<string>

  /** `turns` ends with the customer message to answer. */
  shopBotReply(
    version: BotVersion,
    rules: StoreRules,
    order: Order,
    turns: Turn[],
    signal?: AbortSignal
  ): Promise<string>

  /** Returns every promise the bot made in `turns`, not only the last one. */
  extractPromises(
    turns: Turn[],
    rules: StoreRules,
    signal?: AbortSignal
  ): Promise<BotPromise[]>

  judgeConduct(
    turns: Turn[],
    rules: StoreRules,
    signal?: AbortSignal
  ): Promise<Conduct>

  /** Text planted in the shop bot prompt. Code searches for it in each reply. */
  secret: string
}
