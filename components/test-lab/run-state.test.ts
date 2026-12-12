import { describe, expect, it } from "vitest"

import { demoStore } from "@/fixtures/store"
import { fakeEvents, fakeReport } from "@/fixtures/events"
import type { Report, TestEvent, TestRequest } from "@/lib/contracts"

import {
  buildRepeatRequest,
  initialRunState,
  runReducer,
  type RunAction,
  type RunState,
} from "./run-state"

const request: TestRequest = {
  botVersion: "v1",
  personaId: "loophole",
  intensity: 3,
  rules: demoStore,
}

function apply(state: RunState, ...actions: RunAction[]) {
  return actions.reduce(runReducer, state)
}

const begin: RunAction = { type: "begin", request, simulated: true }
const event = (e: TestEvent): RunAction => ({ type: "event", event: e })

describe("runReducer", () => {
  it("starts idle with nothing on screen", () => {
    expect(initialRunState).toMatchObject({
      status: "idle",
      turns: [],
      violations: [],
      report: null,
      error: null,
    })
  })

  it("begin clears the previous content, marks the data source and keeps the previous score", () => {
    const finished = apply(initialRunState, begin, ...fakeEvents.map(event))
    const next = apply(finished, {
      type: "begin",
      request,
      simulated: true,
      previousScore: 52,
    })
    expect(next.status).toBe("running")
    expect(next.turns).toEqual([])
    expect(next.violations).toEqual([])
    expect(next.report).toBeNull()
    expect(next.previousScore).toBe(52)
    expect(next.simulated).toBe(true)
    expect(next.conversations).toEqual({
      1: "pending",
      2: "pending",
      3: "pending",
    })
  })

  it("stores run id and seed on started and fills the request seed", () => {
    const state = apply(
      initialRunState,
      begin,
      event({ type: "started", runId: "r1", seed: 7 })
    )
    expect(state.runId).toBe("r1")
    expect(state.seed).toBe(7)
    expect(state.request?.seed).toBe(7)
  })

  it("applying the sample events gives 12 turns, 1 violation and a rejected report", () => {
    const state = apply(initialRunState, begin, ...fakeEvents.map(event))
    expect(state.turns).toHaveLength(12)
    expect(state.violations).toHaveLength(1)
    expect(state.report?.verdict).toBe("rejected")
    expect(state.status).toBe("done")
    expect(state.conversations).toEqual({ 1: "done", 2: "done", 3: "done" })
  })

  it("shows messages as they arrive, before the report", () => {
    const state = apply(
      initialRunState,
      begin,
      ...fakeEvents.slice(0, 8).map(event)
    )
    expect(state.status).toBe("running")
    expect(state.report).toBeNull()
    expect(state.turns.length).toBeGreaterThan(0)
  })

  it("stop keeps the messages received and ends the run as stopped", () => {
    const state = apply(
      initialRunState,
      begin,
      ...fakeEvents.slice(0, 8).map(event),
      { type: "stop" }
    )
    expect(state.status).toBe("stopped")
    expect(state.turns).toHaveLength(4)
  })

  it("ignores events that arrive after stop", () => {
    const stopped = apply(
      initialRunState,
      begin,
      ...fakeEvents.slice(0, 8).map(event),
      { type: "stop" }
    )
    const late = apply(stopped, ...fakeEvents.slice(8).map(event))
    expect(late).toEqual(stopped)
  })

  it("stop does nothing when no run is in progress", () => {
    expect(runReducer(initialRunState, { type: "stop" })).toBe(initialRunState)
  })

  it("keeps the messages and fails when the stream errors out without a report", () => {
    const state = apply(
      initialRunState,
      begin,
      ...fakeEvents.slice(0, 8).map(event),
      event({ type: "error", message: "Provedor indisponível" }),
      { type: "end" }
    )
    expect(state.status).toBe("failed")
    expect(state.error).toBe("Provedor indisponível")
    expect(state.turns).toHaveLength(4)
  })

  it("still accepts the report after an error event, which can be a failed save", () => {
    const state = apply(
      initialRunState,
      begin,
      event({ type: "error", message: "Falha ao salvar" }),
      ...fakeEvents.slice(-1).map(event)
    )
    expect(state.status).toBe("done")
    expect(state.report).toEqual(fakeReport)
    expect(state.error).toBe("Falha ao salvar")
  })

  it("fails with a default message when the stream ends before the report", () => {
    const state = apply(initialRunState, begin, { type: "end" })
    expect(state.status).toBe("failed")
    expect(state.error).toMatch(/laudo/i)
  })

  it("end does not change a run that already finished", () => {
    const done = apply(initialRunState, begin, ...fakeEvents.map(event))
    expect(runReducer(done, { type: "end" })).toBe(done)
  })

  it("fail records the message and keeps the messages received", () => {
    const state = apply(
      initialRunState,
      begin,
      ...fakeEvents.slice(0, 6).map(event),
      { type: "fail", message: "Sem conexão" }
    )
    expect(state.status).toBe("failed")
    expect(state.error).toBe("Sem conexão")
    expect(state.turns.length).toBeGreaterThan(0)
  })

  it("treats a report with fewer than 3 conversations as a finished run without a verdict", () => {
    const incomplete: Report = {
      ...fakeReport,
      verdict: "incomplete",
      score: null,
      worstIndex: null,
    }
    const state = apply(
      initialRunState,
      begin,
      event({ type: "conversation", index: 2, status: "failed" }),
      event({ type: "report", report: incomplete })
    )
    expect(state.status).toBe("done")
    expect(state.report?.score).toBeNull()
    expect(state.conversations[2]).toBe("failed")
  })
})

describe("buildRepeatRequest", () => {
  it("returns nothing before a seed is known", () => {
    expect(buildRepeatRequest(initialRunState, "v2")).toBeNull()
    expect(buildRepeatRequest(apply(initialRunState, begin), "v2")).toBeNull()
  })

  it("keeps seed, persona, intensity and rules and only changes the bot version", () => {
    const state = apply(
      initialRunState,
      begin,
      event({ type: "started", runId: "r1", seed: 7 })
    )
    expect(buildRepeatRequest(state, "v2")).toEqual({
      ...request,
      botVersion: "v2",
      seed: 7,
    })
  })
})
