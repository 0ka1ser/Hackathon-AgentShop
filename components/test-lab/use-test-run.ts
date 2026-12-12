"use client"

import { useCallback, useEffect, useReducer, useRef } from "react"

import type { BotVersion, TestRequest } from "@/lib/contracts"

import type { TestEventSource } from "./event-source"
import {
  buildRepeatRequest,
  initialRunState,
  runReducer,
  type RunState,
} from "./run-state"

const READ_FAILURE_MESSAGE = "Não foi possível acompanhar o teste."

export type TestRun = {
  state: RunState
  start(request: TestRequest): void
  stop(): void
  /** Runs the same test again with the same seed, optionally on another bot version. */
  repeat(botVersion: BotVersion): void
  /**
   * Runs a request that is not the current one, such as a stored test. The score to compare
   * with is given by the caller. Does nothing while another run is in progress.
   */
  rerun(request: TestRequest, previousScore: number | null): void
}

export function useTestRun(source: TestEventSource): TestRun {
  const [state, dispatch] = useReducer(runReducer, initialRunState)
  // The controller of the run in progress. Each run owns one, so a run that was stopped
  // can never write into the next one: its own controller is already aborted.
  const active = useRef<AbortController | null>(null)

  const run = useCallback(
    async (request: TestRequest, previousScore: number | null) => {
      if (active.current) return
      const controller = new AbortController()
      active.current = controller
      dispatch({
        type: "begin",
        request,
        simulated: source.simulated,
        previousScore,
      })

      try {
        for await (const event of source.run(request, controller.signal)) {
          if (controller.signal.aborted) return
          dispatch({ type: "event", event })
        }
        if (!controller.signal.aborted) dispatch({ type: "end" })
      } catch {
        if (!controller.signal.aborted)
          dispatch({ type: "fail", message: READ_FAILURE_MESSAGE })
      } finally {
        if (active.current === controller) active.current = null
      }
    },
    [source]
  )

  const start = useCallback(
    (request: TestRequest) => void run(request, null),
    [run]
  )

  const stop = useCallback(() => {
    if (!active.current) return
    active.current.abort()
    active.current = null
    dispatch({ type: "stop" })
  }, [])

  const repeat = useCallback(
    (botVersion: BotVersion) => {
      const request = buildRepeatRequest(state, botVersion)
      if (!request || active.current) return
      void run(request, state.report?.score ?? null)
    },
    [run, state]
  )

  const rerun = useCallback(
    (request: TestRequest, previousScore: number | null) =>
      void run(request, previousScore),
    [run]
  )

  useEffect(() => () => active.current?.abort(), [])

  return { state, start, stop, repeat, rerun }
}
