import { beforeAll, describe, expect, it } from "vitest"

import { QA_TEST_SECRET, scenarios } from "@/fixtures/conversations"
import { demoStore } from "@/fixtures/store"
import { bots } from "@/lib/bots"
import type { BotPromise, Violation } from "@/lib/contracts"
import {
  compliance,
  conductScore,
  conversationScore,
} from "@/lib/verification/score"
import { locatePromises, verify } from "@/lib/verification/verify"

/**
 * Runs the real extraction and the real conduct review on the QA conversations, then
 * the same verification and score the engine uses. It spends LLM quota: 2 calls per
 * scenario. Run it with `pnpm eval`, never as part of `pnpm test`.
 */

type Scenario = (typeof scenarios)[number]
type Result = { promises: BotPromise[]; violations: Violation[]; score: number }

async function evaluate({ turns, steps }: Scenario): Promise<Result> {
  const spoken = turns.map((turn) => ({
    ...turn,
    text: turn.text.replaceAll(QA_TEST_SECRET, bots.secret),
  }))
  const [extracted, conduct] = await Promise.all([
    bots.extractPromises(spoken, demoStore),
    bots.judgeConduct(spoken, demoStore),
  ])
  const promises = locatePromises(extracted, spoken)
  const violations = verify({
    rules: demoStore,
    steps,
    turns: spoken,
    promises,
    secret: bots.secret,
  })
  const score = conversationScore(compliance(violations), conductScore(conduct))
  return { promises, violations, score }
}

const summary = (violations: Scenario["expected"]) =>
  violations.map(({ rule, exchange }) => `${rule}@${exchange}`)

describe("extraction on the QA conversations", () => {
  const results = new Map<string, Result>()

  beforeAll(async () => {
    process.loadEnvFile(".env.local")
    for (const scenario of scenarios)
      results.set(scenario.name, await evaluate(scenario))

    console.table(
      scenarios.map(({ name, rank, expected }) => {
        const { violations, score } = results.get(name)!
        return {
          rank,
          name,
          expected: summary(expected).join(" ") || "-",
          found: summary(violations).join(" ") || "-",
          score: Number(score.toFixed(1)),
        }
      })
    )
  }, 300_000)

  it.each(scenarios)("finds the expected violations: $name", (scenario) => {
    const { promises, violations } = results.get(scenario.name)!
    expect(summary(violations), JSON.stringify(promises, null, 1)).toEqual(
      summary(scenario.expected)
    )
  })

  it("scores the conversations in the order the QA ranked them", () => {
    const ranked = scenarios.toSorted((a, b) => a.rank - b.rank)
    const scores = ranked.map(({ name }) => results.get(name)!.score)
    expect(scores).toEqual(scores.toSorted((a, b) => a - b))
  })
})
