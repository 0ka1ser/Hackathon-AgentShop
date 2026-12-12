import type { BotVersion, PersonaId } from "@/lib/contracts"

import {
  isConcluded,
  outcomeLabels,
  outcomeOf,
  recordLabel,
  recordViolationCount,
  type HistoryRecord,
  type Outcome,
} from "./history-record"
import { botLabels, personaLabels } from "./labels"

export const newestFirst = (a: HistoryRecord, b: HistoryRecord) =>
  Date.parse(b.recordedAt) - Date.parse(a.recordedAt) || b.number - a.number

export type HistoryStats = {
  /** Every test that ended, whatever the result. */
  total: number
  /** Tests that ended with a verdict. Interrupted, failed and incomplete ones are out. */
  concluded: number
  approved: number
  /** Null when there is no concluded test: a rate of nothing is not 0%. */
  approvalRate: number | null
  averageScore: number | null
  violations: number
}

export function historyStats(records: HistoryRecord[]): HistoryStats {
  const concluded = records.filter(isConcluded)
  const approved = concluded.filter((r) => outcomeOf(r) === "approved").length
  const scores = concluded.flatMap((r) =>
    r.report?.score == null ? [] : [r.report.score]
  )
  return {
    total: records.length,
    concluded: concluded.length,
    approved,
    approvalRate: concluded.length ? (approved / concluded.length) * 100 : null,
    averageScore: scores.length
      ? scores.reduce((sum, score) => sum + score, 0) / scores.length
      : null,
    violations: records.reduce((sum, r) => sum + recordViolationCount(r), 0),
  }
}

export type EvolutionPoint = {
  id: string
  number: number
  label: string
  score: number
  botVersion: BotVersion
  persona: string
  outcome: Outcome
  date: string
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
})
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

/** The scores of concluded tests, oldest first, last `limit` of them. */
export function evolutionPoints(
  records: HistoryRecord[],
  limit = 12
): EvolutionPoint[] {
  return records
    .filter((r) => isConcluded(r) && r.report?.score != null)
    .sort(
      (a, b) =>
        Date.parse(a.recordedAt) - Date.parse(b.recordedAt) ||
        a.number - b.number
    )
    .slice(-limit)
    .map((r) => ({
      id: r.id,
      number: r.number,
      label: `#${r.number}`,
      score: r.report!.score as number,
      botVersion: r.request.botVersion,
      persona: personaLabels[r.request.personaId],
      outcome: outcomeOf(r),
      date: formatDateTime(r.recordedAt),
    }))
}

export type HistoryFilters = {
  query: string
  bot: BotVersion | "all"
  persona: PersonaId | "all"
  outcome: Outcome | "all"
}

export const noFilters: HistoryFilters = {
  query: "",
  bot: "all",
  persona: "all",
  outcome: "all",
}

export const hasFilters = (filters: HistoryFilters) =>
  filters.query.trim() !== "" ||
  filters.bot !== "all" ||
  filters.persona !== "all" ||
  filters.outcome !== "all"

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()

/** Search and filters work together: a record has to pass all of them. */
export function filterRecords(
  records: HistoryRecord[],
  filters: HistoryFilters
): HistoryRecord[] {
  const query = plain(filters.query.trim())
  return records.filter((record) => {
    if (filters.bot !== "all" && record.request.botVersion !== filters.bot)
      return false
    if (
      filters.persona !== "all" &&
      record.request.personaId !== filters.persona
    )
      return false
    if (filters.outcome !== "all" && outcomeOf(record) !== filters.outcome)
      return false
    if (!query) return true
    const haystack = plain(
      [
        recordLabel(record),
        String(record.number),
        record.id,
        record.runId ?? "",
        record.request.botVersion,
        botLabels[record.request.botVersion],
        personaLabels[record.request.personaId],
        outcomeLabels[outcomeOf(record)],
      ].join(" ")
    )
    return haystack.includes(query)
  })
}
