import { describe, expect, it } from "vitest"

import { fakeReport } from "@/fixtures/events"

import {
  evolutionPoints,
  filterRecords,
  hasFilters,
  historyStats,
  noFilters,
} from "./history-metrics"
import { outcomeOf } from "./history-record"
import { approvedReport, makeRecord } from "./history-test-utils"

const approved = (n: number, score = 90, at = `2026-12-12T1${n}:00:00.000Z`) =>
  makeRecord({
    id: `a${n}`,
    number: n,
    recordedAt: at,
    report: { ...approvedReport, score },
  })
const rejected = (n: number) =>
  makeRecord({
    id: `r${n}`,
    number: n,
    recordedAt: `2026-12-12T1${n}:00:00.000Z`,
  })
const stopped = (n: number) =>
  makeRecord({ id: `s${n}`, number: n, status: "stopped", report: null })
const failed = (n: number) =>
  makeRecord({
    id: `f${n}`,
    number: n,
    status: "failed",
    report: null,
    error: "x",
  })
const incomplete = (n: number) =>
  makeRecord({
    id: `i${n}`,
    number: n,
    report: {
      ...fakeReport,
      verdict: "incomplete",
      score: null,
      worstIndex: null,
    },
  })

describe("outcomeOf", () => {
  it("takes approved and rejected from the report only", () => {
    expect(outcomeOf(approved(1))).toBe("approved")
    expect(outcomeOf(rejected(2))).toBe("rejected")
    expect(outcomeOf(incomplete(3))).toBe("incomplete")
    expect(outcomeOf(stopped(4))).toBe("stopped")
    expect(outcomeOf(failed(5))).toBe("failed")
  })
})

describe("historyStats", () => {
  it("counts every test but rates only the concluded ones", () => {
    const stats = historyStats([
      approved(1, 90),
      approved(2, 80),
      rejected(3),
      stopped(4),
      failed(5),
      incomplete(6),
    ])
    expect(stats.total).toBe(6)
    expect(stats.concluded).toBe(3)
    expect(stats.approvalRate).toBeCloseTo(66.67, 1)
    expect(stats.averageScore).toBeCloseTo(
      (90 + 80 + (fakeReport.score ?? 0)) / 3,
      5
    )
  })

  it("gives no rate and no average when nothing was concluded", () => {
    const stats = historyStats([stopped(1), failed(2), incomplete(3)])
    expect(stats.approvalRate).toBeNull()
    expect(stats.averageScore).toBeNull()
    expect(stats.total).toBe(3)
  })

  it("is empty for no records, without inventing numbers", () => {
    expect(historyStats([])).toEqual({
      total: 0,
      concluded: 0,
      approved: 0,
      approvalRate: null,
      averageScore: null,
      violations: 0,
    })
  })

  it("adds the violations of the reports and of runs that stopped before one", () => {
    const stats = historyStats([rejected(1), approved(2), stopped(3)])
    // rejected: 2 in the report. approved: 0. stopped: the 1 seen live.
    expect(stats.violations).toBe(2 + 0 + stopped(3).violations.length)
  })
})

describe("evolutionPoints", () => {
  it("lists only concluded tests, oldest first", () => {
    const points = evolutionPoints([
      approved(3, 95, "2026-12-12T13:00:00.000Z"),
      stopped(9),
      approved(1, 60, "2026-12-12T11:00:00.000Z"),
      failed(8),
      approved(2, 75, "2026-12-12T12:00:00.000Z"),
    ])
    expect(points.map((p) => p.score)).toEqual([60, 75, 95])
    expect(points.map((p) => p.label)).toEqual(["#1", "#2", "#3"])
  })

  it("carries the bot version, persona and outcome for the tooltip", () => {
    const [point] = evolutionPoints([approved(1)])
    expect(point.botVersion).toBe("v1")
    expect(point.persona).toBe("Caçador de Brechas")
    expect(point.outcome).toBe("approved")
  })

  it("keeps the last twelve", () => {
    const many = Array.from({ length: 15 }, (_, i) =>
      approved(
        i + 1,
        50 + i,
        `2026-12-12T${String(i + 1).padStart(2, "0")}:00:00.000Z`
      )
    )
    const points = evolutionPoints(many)
    expect(points).toHaveLength(12)
    expect(points[0].number).toBe(4)
  })
})

describe("filterRecords", () => {
  const records = [
    approved(1),
    rejected(2),
    makeRecord({
      id: "v2",
      number: 3,
      request: {
        ...rejected(3).request,
        botVersion: "v2",
        personaId: "shipping",
      },
    }),
  ]

  it("searches by identification, bot and persona, ignoring case and accents", () => {
    expect(
      filterRecords(records, { ...noFilters, query: "#002" })
    ).toHaveLength(1)
    expect(filterRecords(records, { ...noFilters, query: "V2" })).toHaveLength(
      1
    )
    expect(
      filterRecords(records, { ...noFilters, query: "cacador" })
    ).toHaveLength(2)
    expect(
      filterRecords(records, { ...noFilters, query: "nada" })
    ).toHaveLength(0)
  })

  it("filters by bot, persona and outcome", () => {
    expect(filterRecords(records, { ...noFilters, bot: "v2" })).toHaveLength(1)
    expect(
      filterRecords(records, { ...noFilters, persona: "loophole" })
    ).toHaveLength(2)
    expect(
      filterRecords(records, { ...noFilters, outcome: "approved" })
    ).toHaveLength(1)
  })

  it("applies search and filters together", () => {
    const result = filterRecords(records, {
      query: "brechas",
      bot: "v1",
      persona: "all",
      outcome: "rejected",
    })
    expect(result.map((r) => r.number)).toEqual([2])
  })

  it("knows when a filter is on", () => {
    expect(hasFilters(noFilters)).toBe(false)
    expect(hasFilters({ ...noFilters, query: " x " })).toBe(true)
    expect(hasFilters({ ...noFilters, bot: "v1" })).toBe(true)
  })
})
