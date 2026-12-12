"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { newestFirst } from "./history-metrics"
import type { HistoryRecord } from "./history-record"
import type { HistoryLoad, HistoryStore, SaveResult } from "./history-store"

export type HistoryProblem =
  | { kind: "load"; reason: NonNullable<HistoryLoad["error"]> }
  | { kind: "save"; reason: Extract<SaveResult, { ok: false }>["reason"] }

export type History = {
  /** `loading` until the stored records were read. The server renders `loading`, so hydration matches. */
  phase: "loading" | "ready"
  /** Newest first. */
  records: HistoryRecord[]
  /** Stored entries that could not be read and were left out. */
  skipped: number
  problem: HistoryProblem | null
  location: HistoryStore["location"]
  /** Adds a finished test. It stays in the list even when it could not be stored. */
  add(record: Omit<HistoryRecord, "number">): void
}

export function useHistory(store: HistoryStore): History {
  const [phase, setPhase] = useState<History["phase"]>("loading")
  const [records, setRecords] = useState<HistoryRecord[]>([])
  const [skipped, setSkipped] = useState(0)
  const [problem, setProblem] = useState<HistoryProblem | null>(null)
  // The same list, readable between renders, so two tests ending back to back get two numbers.
  const latest = useRef<HistoryRecord[]>([])

  useEffect(() => {
    let alive = true
    store.load().then((loaded) => {
      if (!alive) return
      // A test may have ended while the records were being read. Keep it.
      const known = new Set(loaded.records.map((record) => record.id))
      const merged = [
        ...loaded.records,
        ...latest.current.filter((record) => !known.has(record.id)),
      ].sort(newestFirst)
      latest.current = merged
      setRecords(merged)
      setSkipped(loaded.skipped)
      if (loaded.error) setProblem({ kind: "load", reason: loaded.error })
      setPhase("ready")
    })
    return () => {
      alive = false
    }
  }, [store])

  const add = useCallback(
    (input: Omit<HistoryRecord, "number">) => {
      if (latest.current.some((record) => record.id === input.id)) return
      const number =
        latest.current.reduce(
          (max, record) => Math.max(max, record.number),
          0
        ) + 1
      const record: HistoryRecord = { ...input, number }
      latest.current = [record, ...latest.current].sort(newestFirst)
      setRecords(latest.current)
      void store.save(record).then((result) => {
        if (!result.ok) setProblem({ kind: "save", reason: result.reason })
      })
    },
    [store]
  )

  return { phase, records, skipped, problem, location: store.location, add }
}
