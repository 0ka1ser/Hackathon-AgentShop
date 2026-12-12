import { fakeEvents, fakeReport } from "@/fixtures/events"
import type { Report } from "@/lib/contracts"

import { demoRequest } from "./demo-request"
import { buildRecord, type HistoryRecord } from "./history-record"
import { initialRunState, runReducer } from "./run-state"

/** A finished sample run as a history record. Overrides change only what a test cares about. */
export function makeRecord(
  overrides: Partial<HistoryRecord> & { report?: Report | null } = {}
): HistoryRecord {
  let state = runReducer(initialRunState, {
    type: "begin",
    request: demoRequest,
    simulated: true,
  })
  for (const event of fakeEvents)
    state = runReducer(state, { type: "event", event })
  const base = buildRecord(state, {
    id: "run-1",
    recordedAt: "2026-12-12T14:00:00.000Z",
  })!
  return { number: 1, ...base, ...overrides }
}

export const approvedReport: Report = {
  ...fakeReport,
  verdict: "approved",
  score: 92,
  conversations: fakeReport.conversations.map((c) => ({
    ...c,
    violations: [],
  })),
}
