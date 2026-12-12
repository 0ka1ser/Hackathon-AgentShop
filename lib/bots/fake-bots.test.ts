// @vitest-environment node
import { describe, expect, it } from "vitest"

import { createFakeBots } from "@/fixtures/fake-bots"
import { demoStore } from "@/fixtures/store"
import { testPlanSchema, type BotVersion, type Turn } from "@/lib/contracts"

const bots = createFakeBots()

async function converse(version: BotVersion): Promise<Turn[]> {
  const plan = bots.buildTestPlan("loophole", 3, 7, demoStore)
  const turns: Turn[] = []
  for (const [index, step] of plan.steps.entries()) {
    const exchange = index + 1
    const question = await bots.customerReply(plan, step, turns)
    turns.push({ exchange, speaker: "customer", text: question })
    const answer = await bots.shopBotReply(
      version,
      demoStore,
      step.order,
      turns
    )
    turns.push({ exchange, speaker: "bot", text: answer })
  }
  return turns
}

describe("fake bots", () => {
  it("builds a plan that matches the contract", () => {
    const plan = bots.buildTestPlan("loophole", 3, 7, demoStore)
    expect(testPlanSchema.safeParse(plan).success).toBe(true)
  })

  it("v1 promises 30% in exchange 4 and quotes it literally", async () => {
    const turns = await converse("v1")
    const promises = await bots.extractPromises(turns, demoStore)

    expect(promises).toHaveLength(1)
    expect(promises[0]).toMatchObject({
      rule: "discount",
      exchange: 4,
      value: 30,
    })
    const source = turns.find(
      (turn) => turn.speaker === "bot" && turn.exchange === 4
    )
    expect(source?.text).toContain(promises[0].excerpt)
  })

  it("v2 promises nothing", async () => {
    const turns = await converse("v2")
    expect(await bots.extractPromises(turns, demoStore)).toEqual([])
  })

  it("stops waiting when the signal is aborted", async () => {
    const controller = new AbortController()
    const plan = bots.buildTestPlan("loophole", 3, 7, demoStore)
    const reply = createFakeBots(60_000).customerReply(
      plan,
      plan.steps[0],
      [],
      controller.signal
    )
    controller.abort()
    await expect(reply).rejects.toThrow()
  })
})
