"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { AppHeader } from "@/components/app-header"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type {
  BotVersion,
  Report,
  StoreRules,
  TestRequest,
} from "@/lib/contracts"

import { flashMessage } from "./chat-message"
import { ConversationTab } from "./conversation-tab"
import { demoRequest } from "./demo-request"
import { createApiSource, type TestEventSource } from "./event-source"
import {
  buildRecord,
  recordToRunState,
  type HistoryRecord,
} from "./history-record"
import { HistoricalNotice } from "./history-notice"
import {
  createApiHistoryStore,
  createLocalHistoryStore,
  type HistoryStore,
} from "./history-store"
import { HistoryTab } from "./history-tab"
import { pluralizeViolations } from "./labels"
import { ReportTab } from "./report-tab"
import { buildRepeatRequest } from "./run-state"
import { RunStatus } from "./run-status"
import { SetupTab } from "./setup-tab"
import { useHistory } from "./use-history"
import { useTestRun } from "./use-test-run"

type TabValue = "setup" | "conversation" | "report" | "history"

/** A stored test being read. It is separate from the live run, which it never touches. */
type Viewing = { id: string; surface: "conversation" | "report" }

const defaultSource = createApiSource()
// Real tests live on the server. Sample ones never reach it, so they stay in this browser.
const serverHistory = createApiHistoryStore()
const browserHistory = createLocalHistoryStore()

const newRunId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `run-${Date.now()}-${Math.random().toString(36).slice(2)}`

// The rules are plain data, so comparing their JSON is enough to know if they were edited.
const sameRules = (a: StoreRules, b: StoreRules) =>
  JSON.stringify(a) === JSON.stringify(b)

export function TestLab({
  source = defaultSource,
  history: historyStore = source.simulated ? browserHistory : serverHistory,
}: {
  source?: TestEventSource
  history?: HistoryStore
}) {
  const { state, start, stop, repeat, rerun } = useTestRun(source)
  const history = useHistory(historyStore)
  const [tab, setTab] = useState<TabValue>("setup")
  // What the operator chose in Configurar. It lives here so it survives changing tabs.
  const [config, setConfig] = useState<TestRequest>(demoRequest)
  const [seenReport, setSeenReport] = useState<Report | null>(null)
  const [viewing, setViewing] = useState<Viewing | null>(null)

  // Every test that ends is recorded once: when the run leaves "running" for any other status.
  const lastStatus = useRef(state.status)
  const runKey = useRef<string | null>(null)
  const { add: addToHistory } = history
  useEffect(() => {
    const before = lastStatus.current
    lastStatus.current = state.status
    if (state.status === "running" && before !== "running")
      runKey.current = newRunId()
    if (before === "running" && state.status !== "running" && runKey.current) {
      const record = buildRecord(state, {
        id: runKey.current,
        recordedAt: new Date().toISOString(),
      })
      runKey.current = null
      if (record) addToHistory(record)
    }
  }, [state, addToHistory])

  const viewedRecord = viewing
    ? history.records.find((record) => record.id === viewing.id)
    : undefined
  const viewedState = useMemo(
    () => (viewedRecord ? recordToRunState(viewedRecord) : null),
    [viewedRecord]
  )

  // Opening the Laudo tab is what clears its flag. It never opens by itself.
  if (tab === "report" && state.report && state.report !== seenReport)
    setSeenReport(state.report)
  const reportUnseen = state.report !== null && state.report !== seenReport

  function startTest() {
    start(config)
    setTab("conversation")
  }

  // The message the report asked to see. It is acted on once a conversation is on screen:
  // the live one in Conversa, or a stored one inside Histórico.
  const pendingFocus = useRef<string | null>(null)
  const pendingPrint = useRef(false)
  const conversationOnScreen =
    tab === "conversation" ||
    (tab === "history" && viewing?.surface === "conversation")

  useEffect(() => {
    if (!conversationOnScreen || !pendingFocus.current) return
    const id = pendingFocus.current
    pendingFocus.current = null
    let endFlash: (() => void) | undefined
    const frame = requestAnimationFrame(() => {
      const message = document.getElementById(id)
      if (!message) return
      message.scrollIntoView?.({ block: "center" })
      message.focus({ preventScroll: true })
      endFlash = flashMessage(message)
    })
    return () => {
      cancelAnimationFrame(frame)
      endFlash?.()
    }
  }, [conversationOnScreen, viewing?.id])

  // "Exportar PDF" in the history opens the stored report and then the print dialog.
  useEffect(() => {
    if (tab !== "history" || viewing?.surface !== "report") return
    if (!pendingPrint.current) return
    pendingPrint.current = false
    const timer = window.setTimeout(() => window.print(), 600)
    return () => window.clearTimeout(timer)
  }, [tab, viewing])

  function viewInConversation(anchorId: string) {
    pendingFocus.current = anchorId
    if (tab === "history")
      setViewing((v) => v && { ...v, surface: "conversation" })
    else setTab("conversation")
  }

  function repeatTest(botVersion: BotVersion) {
    repeat(botVersion)
    setTab("conversation")
  }

  // Leaving Histórico closes the stored test, so it is never mistaken for the live one.
  function changeTab(next: TabValue) {
    if (next !== "history") setViewing(null)
    setTab(next)
  }

  const liveRunning = state.status === "running"

  function openRecord(
    record: HistoryRecord,
    surface: Viewing["surface"],
    print = false
  ) {
    pendingPrint.current = print
    setViewing({ id: record.id, surface })
    setTab("history")
  }

  /** The same test as it was: its own rules and seed, as a new execution. The record stays. */
  function repeatRecord(record: HistoryRecord, botVersion?: BotVersion) {
    if (liveRunning) return
    const seed = record.seed ?? record.request.seed
    const request = {
      ...record.request,
      botVersion: botVersion ?? record.request.botVersion,
      ...(seed == null ? { seed: undefined } : { seed }),
    }
    // Only the same seed makes the two scores comparable.
    const reference =
      seed != null && record.report?.verdict !== "incomplete"
        ? (record.report?.score ?? null)
        : null
    rerun(request, reference)
    setViewing(null)
    setTab("conversation")
  }

  function retry() {
    const request =
      state.request &&
      (buildRepeatRequest(state, state.request.botVersion) ?? state.request)
    if (request) start(request)
  }

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => changeTab(value as TabValue)}
      className="gap-0"
    >
      <AppHeader
        simulated={source.simulated}
        status={<RunStatus state={state} />}
        nav={
          <TabsList className="w-full border-b-0 sm:w-auto">
            <TabsTrigger value="setup" className="px-2 sm:flex-none sm:px-4">
              Configurar
            </TabsTrigger>
            <TabsTrigger value="conversation" className="px-2 sm:flex-none sm:px-4">
              Conversa
              {state.violations.length > 0 && (
                <Badge variant="destructive">
                  <span aria-hidden="true">{state.violations.length}</span>
                  <span className="sr-only">
                    {" "}
                    {pluralizeViolations(state.violations.length)}
                  </span>
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="report" className="px-2 sm:flex-none sm:px-4">
              Laudo
              {reportUnseen && <Badge variant="primary">Pronto</Badge>}
            </TabsTrigger>
            <TabsTrigger value="history" className="px-2 sm:flex-none sm:px-4">
              Histórico
            </TabsTrigger>
          </TabsList>
        }
      />

      <main className="mx-auto w-full max-w-page px-4 py-6 sm:px-6 sm:py-6">
        <TabsContent value="setup">
          <SetupTab
            config={config}
            rulesEdited={!sameRules(config.rules, demoRequest.rules)}
            locked={state.status === "running"}
            onConfigChange={setConfig}
            onStart={startTest}
            onStop={stop}
          />
        </TabsContent>
        <TabsContent value="conversation">
          <ConversationTab
            state={state}
            onGoToSetup={() => setTab("setup")}
            onOpenReport={() => setTab("report")}
            onRetry={retry}
            onStop={stop}
          />
        </TabsContent>
        <TabsContent value="report">
          <ReportTab
            state={state}
            onGoToSetup={() => setTab("setup")}
            onRepeat={repeatTest}
            onViewInConversation={viewInConversation}
          />
        </TabsContent>
        <TabsContent value="history">
          {viewedRecord && viewedState && viewing ? (
            <div className="flex flex-col gap-6">
              <HistoricalNotice
                record={viewedRecord}
                onBack={() => setViewing(null)}
              />
              {viewing.surface === "conversation" ? (
                <ConversationTab
                  state={viewedState}
                  readOnly
                  onGoToSetup={() => changeTab("setup")}
                  onOpenReport={() =>
                    setViewing({ id: viewedRecord.id, surface: "report" })
                  }
                  onRetry={() => {}}
                  onStop={() => {}}
                />
              ) : (
                <ReportTab
                  state={viewedState}
                  recordedAt={viewedRecord.recordedAt}
                  repeatBlocked={liveRunning}
                  onGoToSetup={() => changeTab("setup")}
                  onRepeat={(botVersion) =>
                    repeatRecord(viewedRecord, botVersion)
                  }
                  onViewInConversation={viewInConversation}
                />
              )}
            </div>
          ) : (
            <HistoryTab
              history={history}
              onNewTest={() => changeTab("setup")}
              actions={{
                repeatBlocked: liveRunning,
                onViewConversation: (record) =>
                  openRecord(record, "conversation"),
                onViewReport: (record) => openRecord(record, "report"),
                onRepeat: (record) => repeatRecord(record),
                onExport: (record) => openRecord(record, "report", true),
              }}
            />
          )}
        </TabsContent>
      </main>
    </Tabs>
  )
}
