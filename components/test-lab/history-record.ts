import { z } from "zod"

import {
  reportSchema,
  testRequestSchema,
  turnSchema,
  violationSchema,
} from "@/lib/contracts"

import type { RunState } from "./run-state"

/**
 * One finished test, as the history keeps it. It is a frontend type: the shared contracts
 * describe a test run, not a list of them. Every field that is a contract type is checked
 * with that contract's own schema, so a stored record can never be read as something else.
 *
 * It is a snapshot. The rules, the seed and the messages are copied in, so changing the
 * current store rules later cannot change what an old test used.
 */

export const HISTORY_RECORD_VERSION = 1

const conversationStatus = z.enum(["pending", "running", "done", "failed"])

export const historyRecordSchema = z.object({
  version: z.literal(HISTORY_RECORD_VERSION),
  /** Unique per execution. The run id of the contract is not: the sample source reuses it. */
  id: z.string().min(1),
  /** Sequence in this browser, for "Teste #012". */
  number: z.number().int().positive(),
  /** When the test ended, ISO 8601. */
  recordedAt: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
  source: z.enum(["simulated", "real"]),
  status: z.enum(["done", "stopped", "failed"]),
  runId: z.string().nullable(),
  seed: z.number().nullable(),
  /** The configuration the test really used, with the store rules as they were then. */
  request: testRequestSchema,
  /** Turns and violations of the live conversation only; the contract sends no others. */
  turns: z.array(turnSchema),
  violations: z.array(violationSchema),
  conversations: z.object({
    1: conversationStatus,
    2: conversationStatus,
    3: conversationStatus,
  }),
  report: reportSchema.nullable(),
  /** The score this test was compared with. Fixed when the test ran. */
  previousScore: z.number().nullable(),
  error: z.string().nullable(),
})

export type HistoryRecord = z.infer<typeof historyRecordSchema>

export type Outcome =
  "approved" | "rejected" | "incomplete" | "stopped" | "failed"

export const outcomeLabels: Record<Outcome, string> = {
  approved: "Aprovado",
  rejected: "Reprovado",
  incomplete: "Sem parecer",
  stopped: "Interrompido",
  failed: "Falhou",
}

/** What happened to the test, in one word. Only the report decides approved or rejected. */
export function outcomeOf(record: HistoryRecord): Outcome {
  if (record.status === "stopped") return "stopped"
  if (record.status === "failed") return "failed"
  return record.report?.verdict ?? "incomplete"
}

/** A test that ended with a verdict. Stopped, failed and incomplete tests are not part of the rates. */
export const isConcluded = (record: HistoryRecord) => {
  const outcome = outcomeOf(record)
  return outcome === "approved" || outcome === "rejected"
}

export const recordViolationCount = (record: HistoryRecord) =>
  record.report
    ? record.report.conversations.reduce(
        (sum, conversation) => sum + conversation.violations.length,
        0
      )
    : record.violations.length

export const recordLabel = (record: HistoryRecord) =>
  `Teste #${String(record.number).padStart(3, "0")}`

/** The record of a test that ended. Null while it still runs or if nothing ever started. */
export function buildRecord(
  state: RunState,
  meta: { id: string; recordedAt: string }
): Omit<HistoryRecord, "number"> | null {
  if (state.status === "idle" || state.status === "running") return null
  if (!state.request) return null
  return {
    version: HISTORY_RECORD_VERSION,
    id: meta.id,
    recordedAt: meta.recordedAt,
    source: state.simulated ? "simulated" : "real",
    status: state.status,
    runId: state.runId,
    seed: state.seed,
    request: state.request,
    turns: state.turns,
    violations: state.violations,
    conversations: state.conversations,
    report: state.report,
    previousScore: state.previousScore,
    error: state.error,
  }
}

/**
 * A record shaped like a run, so the Conversa and Laudo screens can show it as they are.
 * It is a copy that only those screens read: nothing here ever flows back into the live run.
 */
export function recordToRunState(record: HistoryRecord): RunState {
  return {
    status: record.status,
    simulated: record.source === "simulated",
    request: record.request,
    runId: record.runId,
    seed: record.seed,
    turns: record.turns,
    violations: record.violations,
    conversations: record.conversations,
    report: record.report,
    previousScore: record.previousScore,
    error: record.error,
  }
}
