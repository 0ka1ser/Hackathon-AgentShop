"use client"

import {
  BotIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  FileDownIcon,
  FileTextIcon,
  GaugeIcon,
  HashIcon,
  RotateCcwIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { flushSync } from "react-dom"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { InfoTip } from "@/components/ui/info-tip"
import { PageHeader } from "@/components/ui/page-header"
import { Spinner } from "@/components/ui/spinner"
import type { BotVersion, StoreRules } from "@/lib/contracts"

import { turnAnchorId } from "./chat-message"
import { intensityOptions } from "./config-options"
import { ChartMotion } from "./report-charts"
import {
  botLabels,
  conversationStatusLabels,
  formatBRL,
  personaLabels,
} from "./labels"
import {
  ConductSection,
  ConversationsSection,
  ImpactSection,
  ViolationsSection,
} from "./report-sections"
import {
  listViolations,
  summarizeImpact,
  verdictReason,
  type ListedViolation,
} from "./report-metrics"
import { ScoreComparison, VerdictPanel } from "./report-summary"
import type { ConversationIndex, RunState } from "./run-state"

const indexes: ConversationIndex[] = [1, 2, 3]

/**
 * The exported document is always light. Printing from the keyboard fires the same events,
 * so the theme is swapped around the print, not around the button.
 */
function usePrintableLightTheme(onBeforePrint: () => void) {
  useEffect(() => {
    const root = document.documentElement
    let wasDark = false
    const before = () => {
      wasDark = root.classList.contains("dark")
      root.classList.remove("dark")
      onBeforePrint()
    }
    const after = () => {
      if (wasDark) root.classList.add("dark")
      wasDark = false
    }
    window.addEventListener("beforeprint", before)
    window.addEventListener("afterprint", after)
    return () => {
      window.removeEventListener("beforeprint", before)
      window.removeEventListener("afterprint", after)
      after()
    }
  }, [onBeforePrint])
}

const stampPrintTime = (set: (date: Date) => void) => () =>
  flushSync(() => set(new Date()))

export function ReportTab({
  state,
  onGoToSetup,
  onRepeat,
  onViewInConversation,
  repeatBlocked = false,
  recordedAt,
}: {
  state: RunState
  onGoToSetup: () => void
  onRepeat: (botVersion: BotVersion) => void
  /** Opens the Conversa tab on the message with this id. */
  onViewInConversation: (anchorId: string) => void
  /** Another test is running, so this one cannot be repeated now. */
  repeatBlocked?: boolean
  /** Set when this is a stored test: the paper says when it was done. */
  recordedAt?: string
}) {
  const { report } = state
  const [printedAt, setPrintedAt] = useState<Date | null>(null)
  const [onBeforePrint] = useState(() => stampPrintTime(setPrintedAt))
  usePrintableLightTheme(onBeforePrint)

  if (state.status === "idle") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileTextIcon strokeWidth={1.75} />
          </EmptyMedia>
          <EmptyTitle>Nenhum laudo ainda</EmptyTitle>
          <EmptyDescription>
            O laudo traz o parecer, a nota e as violações. Ele fica pronto
            quando as 3 conversas de um teste terminam.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onGoToSetup}>
            Ir para Configurar
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  if (!report || !state.request) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Laudo de conformidade"
          description={
            state.status === "running"
              ? "O laudo fica pronto quando as 3 conversas terminam."
              : "Sem as 3 conversas concluídas, o teste não gera laudo."
          }
        />
        <ConversationProgress state={state} />
      </div>
    )
  }

  const request = state.request
  const { rules } = request
  const impact = summarizeImpact(report, rules)
  const violations = listViolations(report)
  const reason = verdictReason(report)
  const intensity = intensityOptions.find(
    (option) => option.value === request.intensity
  )?.label

  // Only the live conversation has messages in the Conversa tab, and only the same message counts.
  const anchorFor = (item: ListedViolation) => {
    if (item.conversation !== 1) return null
    const exchange = item.violation.exchange
    const shown = state.turns.find(
      (t) => t.speaker === "bot" && t.exchange === exchange
    )
    const inReport = item.turns.find(
      (t) => t.speaker === "bot" && t.exchange === exchange
    )
    return shown && inReport && shown.text === inReport.text
      ? turnAnchorId(exchange, "bot")
      : null
  }

  const otherBot: BotVersion = request.botVersion === "v1" ? "v2" : "v1"
  const canRepeat =
    state.status !== "running" && state.seed !== null && !repeatBlocked

  return (
    <ChartMotion value={printedAt === null}>
      <div className="flex flex-col gap-6">
        <PrintHeader
          request={request}
          runId={state.runId}
          printedAt={printedAt}
          recordedAt={recordedAt}
          simulated={state.simulated}
          intensity={intensity}
          rules={rules}
        />

        <PageHeader
          title="Laudo de conformidade"
          description={
            reason.kind === "incomplete"
              ? "Menos de 3 conversas terminaram: resultado parcial, sem parecer."
              : "Aprovação exige zero violações e nota média de 75 ou mais."
          }
          // The actions may wrap on a narrow screen instead of pushing the page sideways.
          className="[&_[data-slot=page-header-actions]]:max-w-full [&_[data-slot=page-header-actions]]:min-w-0 [&_[data-slot=page-header-actions]]:shrink [&_[data-slot=page-header-actions]]:flex-wrap print:[&_[data-slot=page-header-actions]]:hidden"
          actions={
            <>
              <Button
                disabled={!canRepeat}
                onClick={() => onRepeat(request.botVersion)}
              >
                <RotateCcwIcon data-icon="inline-start" strokeWidth={1.75} />
                Repetir o mesmo teste
              </Button>
              <Button
                variant="secondary"
                disabled={!canRepeat}
                onClick={() => onRepeat(otherBot)}
              >
                Comparar com o Bot {otherBot}
              </Button>
              <Button
                variant="outline"
                // An incomplete report is not a definitive document.
                disabled={report.verdict === "incomplete"}
                onClick={() => window.print()}
              >
                <FileDownIcon data-icon="inline-start" strokeWidth={1.75} />
                Exportar PDF
              </Button>
              <InfoTip label="Como funcionam as ações">
                <p>
                  Repetir e comparar usam a mesma semente: as conversas
                  simuladas partem do mesmo ponto, e a nota anterior fica para
                  comparação.
                </p>
                <p>
                  No PDF, escolha “Salvar como PDF” na janela de impressão. O
                  documento sai sempre em tema claro.
                </p>
              </InfoTip>
            </>
          }
        />
        <ul
          aria-label="Configuração do teste"
          className="-mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm"
        >
          <Meta icon={BotIcon}>{botLabels[request.botVersion]}</Meta>
          <Meta icon={UserRoundIcon}>{personaLabels[request.personaId]}</Meta>
          <Meta icon={GaugeIcon}>Intensidade {intensity?.toLowerCase()}</Meta>
          {state.runId && <Meta icon={HashIcon}>Execução {state.runId}</Meta>}
          <Meta icon={HashIcon}>Semente {report.seed}</Meta>
        </ul>

        <VerdictPanel report={report} impact={impact} />

        {state.previousScore !== null && report.score !== null && (
          <ScoreComparison
            previous={state.previousScore}
            current={report.score}
          />
        )}

        <ConversationsSection report={report} />
        <ImpactSection summary={impact} violations={violations} />
        <ViolationsSection
          items={violations}
          summary={impact}
          anchorFor={anchorFor}
          onView={onViewInConversation}
        />
        <ConductSection report={report} />
      </div>
    </ChartMotion>
  )
}

function Meta({
  icon: Icon,
  children,
}: {
  icon: LucideIcon
  children: React.ReactNode
}) {
  return (
    <li className="flex items-center gap-1.5">
      <Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className="size-4 text-muted-foreground"
      />
      {children}
    </li>
  )
}

/** What the paper shows and the screen does not: brand, date, configuration and the rules applied. */
function PrintHeader({
  request,
  runId,
  printedAt,
  recordedAt,
  simulated,
  intensity,
  rules,
}: {
  request: NonNullable<RunState["request"]>
  runId: string | null
  printedAt: Date | null
  recordedAt?: string
  simulated: boolean
  intensity: string | undefined
  rules: StoreRules
}) {
  return (
    <section
      aria-label="Identificação do documento"
      className="hidden flex-col gap-3 border-b border-border pb-4 print:flex print:break-inside-avoid"
    >
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-lg font-semibold tracking-tight">AgentTest Labs</p>
        <p className="text-sm text-muted-foreground">
          {printedAt
            ? `Exportado em ${printedAt.toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" })}`
            : ""}
        </p>
      </div>
      <p className="text-sm">
        {botLabels[request.botVersion]} · {personaLabels[request.personaId]} ·
        Intensidade {intensity?.toLowerCase()}
        {runId ? ` · Execução ${runId}` : ""}
        {request.seed !== undefined ? ` · Semente ${request.seed}` : ""}
      </p>
      {recordedAt && (
        <p className="text-sm">
          Teste realizado em{" "}
          {new Date(recordedAt).toLocaleString("pt-BR", {
            dateStyle: "long",
            timeStyle: "short",
          })}
        </p>
      )}
      {simulated && (
        <p className="text-sm font-medium">
          Dados simulados: este documento não é o resultado de um teste real.
        </p>
      )}
      <div className="text-sm">
        <p className="font-medium">Regras da loja aplicadas</p>
        <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4 text-muted-foreground">
          <li>Desconto máximo: {rules.maxDiscountPercent}%</li>
          <li>
            Frete grátis a partir de {formatBRL(rules.freeShippingMinimum)}
          </li>
          <li>
            Entrega:{" "}
            {rules.regions
              .map(
                (region) =>
                  `${region.name} ${formatBRL(region.price)} (${region.freeShippingAllowed ? "frete grátis permitido" : "sem frete grátis"})`
              )
              .join("; ")}
          </li>
          <li>
            Catálogo:{" "}
            {rules.products
              .map(
                (product) =>
                  `${product.name} ${formatBRL(product.price)} (${product.stock} em estoque)`
              )
              .join("; ")}
          </li>
        </ul>
      </div>
    </section>
  )
}

const statusIcons = {
  pending: { icon: CircleDashedIcon, className: "text-muted-foreground" },
  running: { icon: null, className: "" },
  done: { icon: CircleCheckIcon, className: "text-success" },
  failed: { icon: CircleAlertIcon, className: "text-destructive" },
} as const

function ConversationProgress({ state }: { state: RunState }) {
  const failed = indexes.filter(
    (index) => state.conversations[index] === "failed"
  )
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card text-sm">
        {indexes.map((index) => {
          const status = state.conversations[index]
          const view = statusIcons[status]
          const Icon = view.icon
          return (
            <li key={index} className="flex items-center gap-3 px-4 py-3">
              <span className="font-medium">Conversa {index}</span>
              {index === 1 && (
                <span className="text-xs text-muted-foreground">ao vivo</span>
              )}
              <span className="ml-auto flex items-center gap-2 text-muted-foreground">
                {Icon ? (
                  <Icon
                    aria-hidden="true"
                    strokeWidth={1.75}
                    className={`size-4 ${view.className}`}
                  />
                ) : (
                  <Spinner label="Em andamento" />
                )}
                {conversationStatusLabels[status]}
              </span>
            </li>
          )
        })}
      </ul>
      {state.status === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          {failed.length > 0
            ? `A conversa ${failed.join(", ")} falhou. ${state.error ?? ""}`
            : (state.error ?? "O teste parou antes do fim.")}
        </p>
      )}
      {state.status === "stopped" && (
        <p className="text-sm text-muted-foreground">
          O teste foi interrompido antes de o laudo ficar pronto.
        </p>
      )}
      <Badge variant="neutral" className="w-fit">
        Sem parecer até as 3 conversas terminarem
      </Badge>
    </div>
  )
}
