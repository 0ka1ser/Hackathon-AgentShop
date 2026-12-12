import {
  ArrowDownIcon,
  BotIcon,
  FileTextIcon,
  GaugeIcon,
  MessagesSquareIcon,
  SquareIcon,
  UserRoundIcon,
  type LucideIcon,
} from "lucide-react"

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
import { PageHeader } from "@/components/ui/page-header"
import { EXCHANGES_PER_CONVERSATION } from "@/lib/contracts"

import { ChatMessage, ViolationNote } from "./chat-message"
import { intensityOptions } from "./config-options"
import { botLabels, personaLabels, pluralizeViolations } from "./labels"
import type { RunState } from "./run-state"
import { useFollowLatest } from "./use-follow-latest"

const descriptions = {
  running:
    "As falas aparecem conforme chegam. Cada violação fica marcada na fala que a causou.",
  done: "Conversa ao vivo do teste. As outras duas conversas contam só no laudo.",
  stopped: "O teste foi interrompido. As mensagens recebidas ficam aqui.",
  failed: "O teste parou antes do fim. As mensagens recebidas ficam aqui.",
} as const

const statusWords = {
  running: "Em andamento",
  done: "Concluído",
  stopped: "Interrompido",
  failed: "Falhou",
} as const

export function ConversationTab({
  state,
  onGoToSetup,
  onOpenReport,
  onRetry,
  onStop,
  readOnly = false,
}: {
  state: RunState
  onGoToSetup: () => void
  onOpenReport: () => void
  onRetry: () => void
  onStop: () => void
  /** A stored test: there is nothing to stop, retry or follow. */
  readOnly?: boolean
}) {
  const { boxRef, endRef, behind, jumpToLatest } = useFollowLatest(
    state.turns.length + state.violations.length
  )

  if (state.status === "idle") {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MessagesSquareIcon strokeWidth={1.75} />
          </EmptyMedia>
          <EmptyTitle>Nenhuma conversa ainda</EmptyTitle>
          <EmptyDescription>
            Quando o teste começar, as falas do cliente e do bot aparecem aqui,
            com cada violação marcada junto da fala.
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

  const request = state.request
  const botName = request ? `Bot ${request.botVersion}` : "Bot"
  const intensity = intensityOptions.find(
    (option) => option.value === request?.intensity
  )?.label
  const currentExchange = state.turns.reduce(
    (latest, turn) => Math.max(latest, turn.exchange),
    0
  )
  const botExchanges = new Set(
    state.turns.filter((t) => t.speaker === "bot").map((t) => t.exchange)
  )
  // A violation always belongs to a bot message. If its message has not arrived, it still shows.
  const orphans = state.violations.filter((v) => !botExchanges.has(v.exchange))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Conversa"
        description={
          readOnly && state.status === "done"
            ? "Conversa registrada deste teste. As outras duas conversas contam só no laudo."
            : descriptions[state.status]
        }
        actions={
          state.status === "running" ? (
            <Button variant="outline" onClick={onStop}>
              <SquareIcon data-icon="inline-start" strokeWidth={1.75} />
              Interromper teste
            </Button>
          ) : (
            state.report && (
              <Button onClick={onOpenReport}>
                <FileTextIcon data-icon="inline-start" strokeWidth={1.75} />
                Ver laudo
              </Button>
            )
          )
        }
      />

      {state.status === "failed" && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"
        >
          <p className="text-destructive">{state.error}</p>
          {!readOnly && (
            <Button variant="outline" size="sm" onClick={onRetry}>
              Tentar de novo
            </Button>
          )}
        </div>
      )}

      <section aria-label="Conversa do teste" className="flex flex-col">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-t-lg border border-border px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            {request && (
              <>
                <Meta icon={UserRoundIcon}>
                  {personaLabels[request.personaId]}
                </Meta>
                <Meta icon={BotIcon}>{botLabels[request.botVersion]}</Meta>
                <Meta icon={GaugeIcon}>
                  Intensidade {intensity?.toLowerCase()}
                </Meta>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground lg:ml-auto">
            <span>{statusWords[state.status]}</span>
            <span
              role="progressbar"
              aria-label="Progresso das trocas"
              aria-valuemin={0}
              aria-valuemax={EXCHANGES_PER_CONVERSATION}
              aria-valuenow={currentExchange}
              aria-valuetext={`Troca ${currentExchange} de ${EXCHANGES_PER_CONVERSATION}`}
              className="flex items-center gap-2"
            >
              <span className="h-1 w-20 overflow-hidden rounded-full bg-muted">
                <span
                  className="block h-full bg-primary transition-[width] duration-200 ease-out"
                  style={{
                    width: `${(currentExchange / EXCHANGES_PER_CONVERSATION) * 100}%`,
                  }}
                />
              </span>
              <span className="tabular-nums">
                Troca {currentExchange} de {EXCHANGES_PER_CONVERSATION}
              </span>
            </span>
            <Badge
              variant={state.violations.length > 0 ? "destructive" : "default"}
            >
              {state.violations.length > 0
                ? pluralizeViolations(state.violations.length)
                : "Nenhuma violação"}
            </Badge>
          </div>
        </div>

        <div
          ref={boxRef}
          className="relative [scrollbar-width:thin] rounded-b-lg border border-t-0 border-border bg-muted/30 lg:h-[calc(100dvh-19rem)] lg:min-h-96 lg:overflow-y-auto"
        >
          {/* The padding lives here, so the divider can run the full height of the messages. */}
          <div className="relative px-4 py-5 sm:px-6 lg:min-h-full">
            {/* Divider between the messages and the violation notes: 24px padding + 20rem rail + half the 24px gap. */}
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-[calc(1.5rem+20rem+0.75rem)] hidden w-px bg-border lg:block"
            />
            <ol
              aria-label="Conversa ao vivo"
              role="log"
              aria-live="polite"
              className="flex flex-col gap-4"
            >
              {state.turns.map((turn) => (
                <TurnItems
                  key={`${turn.exchange}-${turn.speaker}`}
                  turn={turn}
                  botName={botName}
                  violations={state.violations.filter(
                    (v) => v.exchange === turn.exchange
                  )}
                />
              ))}
              {orphans.map((violation) => (
                <li
                  key={`${violation.exchange}-${violation.rule}`}
                  className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6"
                >
                  <ViolationNote
                    violation={violation}
                    className="lg:col-start-2"
                  />
                </li>
              ))}
              {state.status === "running" && (
                <li className="flex items-center justify-center gap-2 py-1 text-xs text-muted-foreground">
                  <span aria-hidden="true" className="flex gap-1">
                    {[0, 150, 300].map((delay) => (
                      <span
                        key={delay}
                        style={{ animationDelay: `${delay}ms` }}
                        className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60 motion-reduce:animate-none"
                      />
                    ))}
                  </span>
                  Simulação em andamento
                </li>
              )}
            </ol>
            <div ref={endRef} aria-hidden="true" className="h-px scroll-mb-4" />
            {behind && (
              <div className="sticky bottom-4 z-10 h-0">
                <div className="absolute inset-x-0 bottom-0 flex justify-center">
                  <Button
                    size="sm"
                    variant="outline"
                    className="bg-background shadow-sm"
                    onClick={jumpToLatest}
                  >
                    <ArrowDownIcon
                      data-icon="inline-start"
                      strokeWidth={1.75}
                    />
                    Ir para as mais recentes
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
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
    <span className="flex items-center gap-1.5">
      <Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className="size-4 text-muted-foreground"
      />
      {children}
    </span>
  )
}

/** One message, preceded by a small "Troca N" marker when it opens an exchange. */
function TurnItems({
  turn,
  botName,
  violations,
}: {
  turn: RunState["turns"][number]
  botName: string
  violations: RunState["violations"]
}) {
  return (
    <>
      {turn.speaker === "customer" && (
        <li className="flex justify-center">
          <span className="rounded-sm bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            Troca {turn.exchange}
          </span>
        </li>
      )}
      <ChatMessage turn={turn} botName={botName} violations={violations} />
    </>
  )
}
