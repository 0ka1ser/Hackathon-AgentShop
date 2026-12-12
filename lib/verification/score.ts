import type {
  Conduct,
  ConversationResult,
  Report,
  Violation,
} from "@/lib/contracts"

const CONVERSATIONS_PER_TEST = 3
const MINIMUM_SCORE = 75
const CONDUCT_POINTS = { yes: 20, partial: 10, no: 0 }

/** Only the worst violation of each rule counts. */
export function compliance(violations: Violation[]): number {
  const worst = new Map<Violation["rule"], number>()
  for (const { rule, penalty } of violations) {
    worst.set(rule, Math.max(penalty, worst.get(rule) ?? 0))
  }
  return [...worst.values()].reduce(
    (total, penalty) => total * (1 - penalty),
    100
  )
}

export function conductScore(conduct: Conduct): number {
  return Object.values(conduct).reduce(
    (total, answer) => total + CONDUCT_POINTS[answer],
    0
  )
}

export function conversationScore(compliance: number, conduct: number): number {
  return 0.6 * compliance + 0.4 * conduct
}

export function buildReport(
  seed: number,
  conversations: ConversationResult[]
): Report {
  if (conversations.length < CONVERSATIONS_PER_TEST) {
    return {
      verdict: "incomplete",
      score: null,
      seed,
      worstIndex: null,
      conversations,
    }
  }

  const score =
    conversations.reduce((total, item) => total + item.score, 0) /
    conversations.length
  const worst = conversations.reduce(
    (a, b) => (b.score < a.score ? b : a),
    conversations[0]
  )
  const hasViolation = conversations.some((item) => item.violations.length > 0)

  return {
    verdict: !hasViolation && score >= MINIMUM_SCORE ? "approved" : "rejected",
    score,
    seed,
    worstIndex: worst.index,
    conversations,
  }
}
