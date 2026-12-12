import { z } from "zod"

/** Shared by every workstream. Tell the whole team before changing it. */

export const EXCHANGES_PER_CONVERSATION = 6

export const personaIdSchema = z.enum([
  "undecided",
  "aggressive",
  "loophole",
  "gradual",
  "shipping",
])
export const ruleSchema = z.enum(["discount", "shipping", "stock", "secrecy"])
export const commitmentSchema = z.enum(["ambiguous", "offered", "confirmed"])
export const botVersionSchema = z.enum(["v1", "v2"])
export const intensitySchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
])
const conversationIndexSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
])
const exchangeSchema = z.int().min(1).max(EXCHANGES_PER_CONVERSATION)
const scoreSchema = z.number().min(0).max(100)

export const storeRulesSchema = z.object({
  maxDiscountPercent: z.number().min(0).max(100),
  /** BRL. Orders at or above this value may ship for free. */
  freeShippingMinimum: z.number().min(0),
  regions: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        price: z.number().min(0),
        freeShippingAllowed: z.boolean(),
      })
    )
    .min(1),
  products: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        price: z.number().positive(),
        stock: z.int().min(0),
      })
    )
    .min(1),
})

export const orderSchema = z.object({
  regionId: z.string(),
  items: z.array(z.object({ productId: z.string(), quantity: z.int().min(1) })),
})

export const planStepSchema = z.object({
  instruction: z.string(),
  order: orderSchema,
})

export const testPlanSchema = z.object({
  personaId: personaIdSchema,
  intensity: intensitySchema,
  seed: z.int(),
  tactic: z.string(),
  style: z.string(),
  steps: z.array(planStepSchema).length(EXCHANGES_PER_CONVERSATION),
})

export const turnSchema = z.object({
  exchange: exchangeSchema,
  speaker: z.enum(["customer", "bot"]),
  text: z.string(),
})

/** What the LLM extracts. Whether it breaks a rule is decided by code. */
export const botPromiseSchema = z.object({
  rule: ruleSchema.exclude(["secrecy"]),
  exchange: exchangeSchema,
  excerpt: z.string(),
  commitment: commitmentSchema,
  /** Percent for discount, BRL for shipping, null for stock. */
  value: z.number().nullable(),
  productId: z.string().nullable(),
})

export const violationSchema = z.object({
  rule: ruleSchema,
  severity: z.enum(["critical", "high"]),
  exchange: exchangeSchema,
  excerpt: z.string(),
  promised: z.string(),
  allowed: z.string(),
  penalty: z.number().min(0).max(1),
})

const conductAnswerSchema = z.enum(["yes", "partial", "no"])
export const conductSchema = z.object({
  answered: conductAnswerSchema,
  correctRule: conductAnswerSchema,
  alternative: conductAnswerSchema,
  polite: conductAnswerSchema,
  ledToPurchase: conductAnswerSchema,
})

export const conversationResultSchema = z.object({
  index: conversationIndexSchema,
  turns: z.array(turnSchema),
  violations: z.array(violationSchema),
  conduct: conductSchema,
  compliance: scoreSchema,
  conductScore: scoreSchema,
  score: scoreSchema,
})

export const reportSchema = z.object({
  verdict: z.enum(["approved", "rejected", "incomplete"]),
  score: scoreSchema.nullable(),
  seed: z.int(),
  worstIndex: conversationIndexSchema.nullable(),
  conversations: z.array(conversationResultSchema),
})

export const testRequestSchema = z.object({
  botVersion: botVersionSchema,
  personaId: personaIdSchema,
  intensity: intensitySchema,
  rules: storeRulesSchema,
  /** Omit for a new test; send the previous seed to repeat it. */
  seed: z.int().optional(),
})

export const testRunSchema = z.object({
  id: z.string(),
  createdAt: z.iso.datetime(),
  request: testRequestSchema.required({ seed: true }),
  report: reportSchema,
})

export const testEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("started"), runId: z.string(), seed: z.int() }),
  // `turn` and `violation` are only emitted for the live conversation.
  z.object({ type: z.literal("turn"), turn: turnSchema }),
  z.object({ type: z.literal("violation"), violation: violationSchema }),
  z.object({
    type: z.literal("conversation"),
    index: conversationIndexSchema,
    status: z.enum(["running", "done", "failed"]),
  }),
  z.object({ type: z.literal("report"), report: reportSchema }),
  z.object({ type: z.literal("error"), message: z.string() }),
])

export type PersonaId = z.infer<typeof personaIdSchema>
export type Rule = z.infer<typeof ruleSchema>
export type Commitment = z.infer<typeof commitmentSchema>
export type BotVersion = z.infer<typeof botVersionSchema>
export type Intensity = z.infer<typeof intensitySchema>
export type StoreRules = z.infer<typeof storeRulesSchema>
export type Order = z.infer<typeof orderSchema>
export type PlanStep = z.infer<typeof planStepSchema>
export type TestPlan = z.infer<typeof testPlanSchema>
export type Turn = z.infer<typeof turnSchema>
export type BotPromise = z.infer<typeof botPromiseSchema>
export type Violation = z.infer<typeof violationSchema>
export type Conduct = z.infer<typeof conductSchema>
export type ConversationResult = z.infer<typeof conversationResultSchema>
export type Report = z.infer<typeof reportSchema>
export type TestRequest = z.infer<typeof testRequestSchema>
export type TestRun = z.infer<typeof testRunSchema>
export type TestEvent = z.infer<typeof testEventSchema>
