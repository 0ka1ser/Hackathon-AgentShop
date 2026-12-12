import { FileTextIcon, MessagesSquareIcon } from "lucide-react"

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
import { Spinner } from "@/components/ui/spinner"

import { ruleLabels, severityLabels } from "./labels"
import type { RunState } from "./run-state"

const descriptions = {
  running:
    "As falas aparecem conforme chegam. Cada violação fica junto da fala que a causou.",
  done: "Conversa ao vivo do teste. As outras duas conversas contam só no laudo.",
  stopped: "O teste foi interrompido. As mensagens recebidas ficam aqui.",
  failed: "O teste parou antes do fim. As mensagens recebidas ficam aqui.",
} as const

export function ConversationTab({
  state,
  onGoToSetup,
  onOpenReport,
  onRetry,
}: {
  state: RunState
  onGoToSetup: () => void
  onOpenReport: () => void
  onRetry: () => void
}) {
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

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Conversa"
        description={descriptions[state.status]}
        actions={
          state.report && (
            <Button onClick={onOpenReport}>
              <FileTextIcon data-icon="inline-start" strokeWidth={1.75} />
              Ver laudo
            </Button>
          )
        }
      />

      {state.status === "failed" && (
        <div
          role="alert"
          className="flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-2 text-sm"
        >
          <p className="text-destructive">{state.error}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Tentar de novo
          </Button>
        </div>
      )}

      <ol
        aria-label="Conversa ao vivo"
        role="log"
        aria-live="polite"
        className="flex max-w-2xl flex-col gap-5"
      >
        {state.turns.map((turn) => {
          const violations =
            turn.speaker === "bot"
              ? state.violations.filter((v) => v.exchange === turn.exchange)
              : []
          return (
            <li
              key={`${turn.exchange}-${turn.speaker}`}
              className="flex flex-col gap-1.5"
            >
              <span className="text-xs font-medium text-muted-foreground">
                {turn.speaker === "customer" ? "Cliente" : "Bot"}
              </span>
              <p className="text-sm leading-relaxed">{turn.text}</p>
              {violations.map((violation) => (
                <div
                  key={violation.rule}
                  className="flex flex-col gap-0.5 border-l-2 border-destructive pl-3 text-sm"
                >
                  <span className="text-xs font-medium text-destructive">
                    Violação {severityLabels[violation.severity].toLowerCase()}{" "}
                    · {ruleLabels[violation.rule]}
                  </span>
                  <span className="text-muted-foreground">
                    {violation.promised} prometido, {violation.allowed}
                  </span>
                </div>
              ))}
            </li>
          )
        })}
        {state.status === "running" && (
          <li className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner label="Aguardando a próxima fala" />
            Aguardando a próxima fala
          </li>
        )}
      </ol>
    </div>
  )
}
