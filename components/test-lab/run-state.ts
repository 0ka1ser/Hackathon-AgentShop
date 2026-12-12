import type {
  BotVersion,
  Report,
  TestEvent,
  TestRequest,
  Turn,
  Violation,
} from "@/lib/contracts"

export type RunStatus = "idle" | "running" | "done" | "stopped" | "failed"
export type ConversationStatus = "pending" | "running" | "done" | "failed"
export type ConversationIndex = 1 | 2 | 3

export type RunState = {
  status: RunStatus
  /** True when the events come from sample data, not from a real run. */
  simulated: boolean
  /** The request being run. Its seed is filled in when the `started` event arrives. */
  request: TestRequest | null
  runId: string | null
  seed: number | null
  /** Turns and violations of the live conversation only; the contract emits no others. */
  turns: Turn[]
  violations: Violation[]
  conversations: Record<ConversationIndex, ConversationStatus>
  report: Report | null
  /** Score of the test this one repeats, for the before/after comparison. */
  previousScore: number | null
  error: string | null
}

export type RunAction =
  | {
      type: "begin"
      request: TestRequest
      simulated: boolean
      previousScore?: number | null
    }
  | { type: "event"; event: TestEvent }
  /** The operator interrupted the run. */
  | { type: "stop" }
  /** The event stream finished. */
  | { type: "end" }
  /** The event source could not be read. */
  | { type: "fail"; message: string }

const pendingConversations = (): RunState["conversations"] => ({
  1: "pending",
  2: "pending",
  3: "pending",
})

export const initialRunState: RunState = {
  status: "idle",
  simulated: false,
  request: null,
  runId: null,
  seed: null,
  turns: [],
  violations: [],
  conversations: pendingConversations(),
  report: null,
  previousScore: null,
  error: null,
}

const MISSING_REPORT_MESSAGE =
  "A conexão terminou antes de o laudo ficar pronto."

function applyEvent(state: RunState, event: TestEvent): RunState {
  switch (event.type) {
    case "started":
      return {
        ...state,
        runId: event.runId,
        seed: event.seed,
        request: state.request && { ...state.request, seed: event.seed },
      }
    case "turn":
      return { ...state, turns: [...state.turns, event.turn] }
    case "violation":
      return { ...state, violations: [...state.violations, event.violation] }
    case "conversation":
      return {
        ...state,
        conversations: { ...state.conversations, [event.index]: event.status },
      }
    case "report":
      return { ...state, status: "done", report: event.report }
    // An error does not end the run by itself: a failed save is followed by the report.
    // `end` decides whether the run failed.
    case "error":
      return { ...state, error: event.message }
  }
}

export function runReducer(state: RunState, action: RunAction): RunState {
  if (action.type === "begin") {
    return {
      ...initialRunState,
      status: "running",
      simulated: action.simulated,
      request: action.request,
      previousScore: action.previousScore ?? null,
    }
  }

  // Everything else only applies while a run is in progress: late events are dropped.
  if (state.status !== "running") return state

  switch (action.type) {
    case "event":
      return applyEvent(state, action.event)
    case "stop":
      return { ...state, status: "stopped" }
    case "end":
      return {
        ...state,
        status: "failed",
        error: state.error ?? MISSING_REPORT_MESSAGE,
      }
    case "fail":
      return { ...state, status: "failed", error: action.message }
  }
}

/** Same seed, persona, intensity and rules, so the only change is the bot version. */
export function buildRepeatRequest(
  state: RunState,
  botVersion: BotVersion
): TestRequest | null {
  if (!state.request || state.seed === null) return null
  return { ...state.request, botVersion, seed: state.seed }
}
