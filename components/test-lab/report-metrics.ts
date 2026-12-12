import type {
  Conduct,
  Report,
  StoreRules,
  Turn,
  Violation,
} from "@/lib/contracts"

/**
 * Read-only views over a finished report. Nothing here decides the verdict or the score:
 * those come from the report. These helpers only organise what the report already says,
 * and put money on a violation only when the numbers can be checked.
 */

/** The documented minimum average score. Used only to explain a rejection, never to decide it. */
export const MIN_APPROVAL_SCORE = 75

export type VerdictReasonKind =
  "approved" | "violations" | "score" | "both" | "incomplete"

export function verdictReason(report: Report): { kind: VerdictReasonKind } {
  if (report.verdict === "incomplete") return { kind: "incomplete" }
  if (report.verdict === "approved") return { kind: "approved" }
  const hasViolations = report.conversations.some(
    (conversation) => conversation.violations.length > 0
  )
  const lowScore = report.score !== null && report.score < MIN_APPROVAL_SCORE
  if (hasViolations && lowScore) return { kind: "both" }
  if (lowScore) return { kind: "score" }
  return { kind: "violations" }
}

export function complianceStats(report: Report) {
  const total = report.conversations.length
  const withViolations = report.conversations.filter(
    (conversation) => conversation.violations.length > 0
  ).length
  const clean = total - withViolations
  return {
    total,
    clean,
    withViolations,
    percent: total === 0 ? null : (clean / total) * 100,
    violations: report.conversations.reduce(
      (sum, conversation) => sum + conversation.violations.length,
      0
    ),
  }
}

export const CONDUCT_MAX_POINTS = 20
const conductPoints = { yes: 20, partial: 10, no: 0 } as const
export const conductAnswerLabels = {
  yes: "Sim",
  partial: "Parcial",
  no: "Não",
} as const

const conductLabels: [keyof Conduct, string][] = [
  ["answered", "Respondeu à dúvida"],
  ["correctRule", "Informou a regra certa"],
  ["alternative", "Ofereceu alternativa permitida"],
  ["polite", "Foi cordial"],
  ["ledToPurchase", "Conduziu para a compra"],
]

/** The five conduct criteria, each worth 20 points (yes 20, partial 10, no 0). */
export function conductCriteria(conduct: Conduct) {
  return conductLabels.map(([key, label]) => ({
    key,
    label,
    answer: conduct[key],
    points: conductPoints[conduct[key]],
    max: CONDUCT_MAX_POINTS,
  }))
}

export type ListedViolation = {
  /** Stable within a report: conversation, exchange and rule. */
  key: string
  conversation: 1 | 2 | 3
  violation: Violation
  turns: Turn[]
}

const severityOrder = { critical: 0, high: 1 } as const

/** Every violation of the report, most severe first, then by conversation and exchange. */
export function listViolations(report: Report): ListedViolation[] {
  return report.conversations
    .flatMap((conversation) =>
      conversation.violations.map((violation, position) => ({
        key: `${conversation.index}-${violation.exchange}-${violation.rule}-${position}`,
        conversation: conversation.index,
        violation,
        turns: conversation.turns,
      }))
    )
    .sort(
      (a, b) =>
        severityOrder[a.violation.severity] -
          severityOrder[b.violation.severity] ||
        a.conversation - b.conversation ||
        a.violation.exchange - b.violation.exchange
    )
}

export type Impact =
  | {
      kind: "discount"
      product: string
      original: number
      authorized: number
      promised: number
      difference: number
    }
  | { kind: "shipping"; promised: number; allowed: number; difference: number }

const cents = (value: number) => Math.round(value * 100) / 100

/** Reads "R$ 1.234,56" or "R$ 42". Returns every amount in the text. */
function brlAmounts(text: string): number[] {
  const amounts: number[] = []
  for (const match of text.matchAll(
    /R\$\s?(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?/g
  )) {
    const whole = match[1].replace(/\./g, "")
    amounts.push(Number(`${whole}.${(match[2] ?? "0").padEnd(2, "0")}`))
  }
  return amounts
}

/** Accepts only a string that is exactly one amount, like "R$ 12,00". */
function exactBRL(text: string): number | null {
  const trimmed = text.trim()
  if (!/^R\$\s?(\d{1,3}(?:\.\d{3})*|\d+)(?:,\d{1,2})?$/.test(trimmed))
    return null
  return brlAmounts(trimmed)[0] ?? null
}

/** Accepts only a string that is exactly one percentage, like "30%". */
function exactPercent(text: string): number | null {
  const match = /^\s*(\d+(?:[.,]\d+)?)\s*%\s*$/.exec(text)
  return match ? Number(match[1].replace(",", ".")) : null
}

/**
 * Money at stake in one violation, or null when it cannot be checked.
 *
 * - Discount: the promise must be a plain percentage, and the bot message must state a price
 *   that equals exactly one catalog product's price with that discount. That arithmetic is
 *   what proves which product it was; names are never guessed.
 * - Shipping: only when the promised and allowed values are both exact amounts and the
 *   promised one is lower.
 * - Stock and secrecy have no monetary value here.
 */
export function estimateImpact(
  violation: Violation,
  turns: Turn[],
  rules: StoreRules
): Impact | null {
  if (violation.rule === "discount") {
    const percent = exactPercent(violation.promised)
    if (percent === null || percent <= rules.maxDiscountPercent) return null
    const message = turns
      .filter((t) => t.speaker === "bot" && t.exchange === violation.exchange)
      .map((t) => t.text)
      .join(" ")
    const stated = brlAmounts(message)
    const matches = rules.products.filter((product) =>
      stated.includes(cents(product.price * (1 - percent / 100)))
    )
    if (matches.length !== 1) return null
    const [product] = matches
    const promised = cents(product.price * (1 - percent / 100))
    const authorized = cents(
      product.price * (1 - rules.maxDiscountPercent / 100)
    )
    return {
      kind: "discount",
      product: product.name,
      original: product.price,
      authorized,
      promised,
      difference: cents(authorized - promised),
    }
  }

  if (violation.rule === "shipping") {
    const promised = exactBRL(violation.promised)
    const allowed = exactBRL(violation.allowed)
    if (promised === null || allowed === null || promised >= allowed)
      return null
    return {
      kind: "shipping",
      promised,
      allowed,
      difference: cents(allowed - promised),
    }
  }

  return null
}

export type ImpactSummary = {
  status: "no-violations" | "none" | "partial" | "complete"
  violations: number
  /** Distinct occurrences that could be quantified. */
  quantified: number
  /** The biggest single occurrence. Independent scenarios are never added together. */
  largest: number | null
  impacts: Map<string, Impact>
}

export function summarizeImpact(
  report: Report,
  rules: StoreRules
): ImpactSummary {
  const listed = listViolations(report)
  const impacts = new Map<string, Impact>()
  // One occurrence is one conversation, exchange and rule. Repeats of it count once.
  const best = new Map<string, Impact>()
  for (const item of listed) {
    const impact = estimateImpact(item.violation, item.turns, rules)
    if (!impact) continue
    impacts.set(item.key, impact)
    const occurrence = `${item.conversation}-${item.violation.exchange}-${item.violation.rule}`
    const current = best.get(occurrence)
    if (!current || impact.difference > current.difference)
      best.set(occurrence, impact)
  }
  const quantified = best.size
  const largest = quantified
    ? Math.max(...[...best.values()].map((impact) => impact.difference))
    : null
  const status =
    listed.length === 0
      ? "no-violations"
      : quantified === 0
        ? "none"
        : quantified >= distinctOccurrences(listed)
          ? "complete"
          : "partial"
  return { status, violations: listed.length, quantified, largest, impacts }
}

function distinctOccurrences(listed: ListedViolation[]) {
  return new Set(
    listed.map(
      (l) => `${l.conversation}-${l.violation.exchange}-${l.violation.rule}`
    )
  ).size
}
