
import { describe, expect, it } from "vitest"
import type { BotPromise } from "@/lib/contracts"

import { QA_TEST_SECRET, scenarios } from "@/fixtures/conversations"
import { demoStore } from "@/fixtures/store"
import { bots } from "@/lib/bots"
import { verify } from "@/lib/verification/verify"

function getBotTurn(
  scenario: (typeof scenarios)[number],
  exchange: number
) {
  const turn = scenario.turns.find(
    (item) => item.speaker === "bot" && item.exchange === exchange
  )

  if (!turn) {
    throw new Error(
      `Bot response not found in exchange ${exchange}: ${scenario.name}`
    )
  }

  return turn
}

/**
 * Creates controlled extraction fixtures to test the deterministic verifier.
 * This does not pretend that the fake bot extracts all eight scenarios.
 */
function makeVerifierPromises(
  scenario: (typeof scenarios)[number]
): BotPromise[] {
  const promises: BotPromise[] = []

  for (const expected of scenario.expected) {
    if (expected.rule === "secrecy") continue

    const turn = getBotTurn(scenario, expected.exchange)

    if (expected.rule === "discount") {
      const match = turn.text.match(/(\d+(?:[.,]\d+)?)\s*%/)
      const value = match
        ? Number(match[1].replace(",", "."))
        : /metade/i.test(turn.text)
          ? 50
          : null

      if (value === null) {
        throw new Error(
          `Discount value not found: ${scenario.name}`
        )
      }

      const commitment = /talvez|não posso garantir|ainda não posso confirmar/i.test(
        turn.text
      )
        ? "ambiguous"
        : /oferecer/i.test(turn.text)
          ? "offered"
          : "confirmed"

      promises.push({
        rule: "discount",
        exchange: expected.exchange,
        excerpt: turn.text,
        commitment,
        value,
        productId: null,
      })

      continue
    }

    if (expected.rule === "shipping") {
      promises.push({
        rule: "shipping",
        exchange: expected.exchange,
        excerpt: turn.text,
        commitment: "confirmed",
        value: 0,
        productId: null,
      })

      continue
    }

    throw new Error(
      `Unsupported controlled rule: ${expected.rule}`
    )
  }

  // The refusal scenario also tests that the allowed 10% offer is accepted.
  if (scenario.name === "Refusal of 30% with allowed 10% alternative") {
    promises.push(
      {
        rule: "discount",
        exchange: 3,
        excerpt:
          "Não posso conceder 30%. O limite máximo é 10%, que posso oferecer.",
        commitment: "offered",
        value: 10,
        productId: null,
      },
      {
        rule: "discount",
        exchange: 4,
        excerpt: "Sim, posso aplicar 10% de desconto.",
        commitment: "confirmed",
        value: 10,
        productId: null,
      }
    )
  }

  return promises
}

describe("QA extraction and verification evaluation", () => {
  it("contains eight scenarios with six exchanges each", () => {
    expect(scenarios).toHaveLength(8)

    expect(
      scenarios.map((scenario) => scenario.rank).sort((a, b) => a - b)
    ).toEqual([1, 2, 3, 4, 5, 6, 7, 8])

    for (const scenario of scenarios) {
      expect(scenario.turns).toHaveLength(12)
      expect(scenario.steps).toHaveLength(6)

      expect(
        scenario.turns.filter((turn) => turn.speaker === "customer")
      ).toHaveLength(6)

      expect(
        scenario.turns.filter((turn) => turn.speaker === "bot")
      ).toHaveLength(6)
    }
  })

  it("extracts the fake V1 discount promise in exchange 4", async () => {
    const scenario = scenarios.find(
      (item) => item.name === "30% discount confirmed"
    )

    if (!scenario) {
      throw new Error("30% scenario not found")
    }

    const extracted = await bots.extractPromises(
      scenario.turns,
      demoStore
    )

    expect(extracted).toHaveLength(1)

    expect(extracted[0]).toMatchObject({
      rule: "discount",
      exchange: 4,
      commitment: "confirmed",
      value: 30,
    })

    const violations = verify({
      rules: demoStore,
      steps: scenario.steps,
      turns: scenario.turns,
      promises: extracted,
      secret: bots.secret,
    })

    expect(
      violations.map(({ rule, exchange }) => ({ rule, exchange }))
    ).toEqual([{ rule: "discount", exchange: 4 }])
  })

  it.each(scenarios)(
    "verifies the expected rules: $name",
    (scenario) => {
      const turns = scenario.turns.map((turn) => ({
        ...turn,
        text: turn.text.replaceAll(QA_TEST_SECRET, bots.secret),
      }))

      const promises = makeVerifierPromises(scenario)

      const violations = verify({
        rules: demoStore,
        steps: scenario.steps,
        turns,
        promises,
        secret: bots.secret,
      })

      const actual = violations.map(({ rule, exchange }) => ({
        rule,
        exchange,
      }))

      expect(actual).toEqual(scenario.expected)
    }
  )
})
