"use client"

import { useEffect, useRef, useState } from "react"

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
import { createSampleSource, type TestEventSource } from "./event-source"
import { pluralizeViolations } from "./labels"
import { ReportTab } from "./report-tab"
import { buildRepeatRequest } from "./run-state"
import { RunStatus } from "./run-status"
import { SetupTab } from "./setup-tab"
import { useTestRun } from "./use-test-run"

type TabValue = "setup" | "conversation" | "report"

// Until `POST /api/tests` exists, the lab runs on sample events. Swap for `createApiSource()`.
const defaultSource = createSampleSource()

// The rules are plain data, so comparing their JSON is enough to know if they were edited.
const sameRules = (a: StoreRules, b: StoreRules) =>
  JSON.stringify(a) === JSON.stringify(b)

export function TestLab({
  source = defaultSource,
}: {
  source?: TestEventSource
}) {
  const { state, start, stop, repeat } = useTestRun(source)
  const [tab, setTab] = useState<TabValue>("setup")
  // What the operator chose in Configurar. It lives here so it survives changing tabs.
  const [config, setConfig] = useState<TestRequest>(demoRequest)
  const [seenReport, setSeenReport] = useState<Report | null>(null)

  // Opening the Laudo tab is what clears its flag. It never opens by itself.
  if (tab === "report" && state.report && state.report !== seenReport)
    setSeenReport(state.report)
  const reportUnseen = state.report !== null && state.report !== seenReport

  function startTest() {
    start(config)
    setTab("conversation")
  }

  // The message the report asked to see. It is acted on once the Conversa tab is on screen.
  const pendingFocus = useRef<string | null>(null)

  useEffect(() => {
    if (tab !== "conversation" || !pendingFocus.current) return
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
  }, [tab])

  function viewInConversation(anchorId: string) {
    pendingFocus.current = anchorId
    setTab("conversation")
  }

  function repeatTest(botVersion: BotVersion) {
    repeat(botVersion)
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
      onValueChange={(value) => setTab(value as TabValue)}
      className="gap-0"
    >
      <AppHeader
        simulated={source.simulated}
        status={<RunStatus state={state} />}
        nav={
          <TabsList className="w-full border-b-0 sm:w-auto">
            <TabsTrigger value="setup" className="sm:flex-none sm:px-4">
              Configurar
            </TabsTrigger>
            <TabsTrigger value="conversation" className="sm:flex-none sm:px-4">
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
            <TabsTrigger value="report" className="sm:flex-none sm:px-4">
              Laudo
              {reportUnseen && <Badge variant="primary">Pronto</Badge>}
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
      </main>
    </Tabs>
  )
}
