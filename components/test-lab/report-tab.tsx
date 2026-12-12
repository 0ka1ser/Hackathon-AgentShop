import { FileTextIcon } from "lucide-react"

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

import {
  conversationStatusLabels,
  formatScore,
  pluralizeViolations,
  verdictLabels,
} from "./labels"
import type { ConversationIndex, RunState } from "./run-state"

const indexes: ConversationIndex[] = [1, 2, 3]

export function ReportTab({
  state,
  onGoToSetup,
}: {
  state: RunState
  onGoToSetup: () => void
}) {
  const { report } = state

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

  if (!report) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader
          title="Laudo"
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

  const incomplete = report.verdict === "incomplete"

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title={verdictLabels[report.verdict]}
        description={
          incomplete
            ? "Menos de 3 conversas terminaram, então o laudo não traz parecer nem nota."
            : "O bot só é aprovado sem violações e com nota média de pelo menos 75."
        }
      />

      {report.score !== null && (
        <p className="flex items-baseline gap-3">
          <span className="text-[40px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
            {formatScore(report.score)}
          </span>
          <span className="text-sm text-muted-foreground">
            {state.previousScore !== null
              ? `Nota média. Antes: ${formatScore(state.previousScore)}`
              : "Nota média"}
          </span>
        </p>
      )}

      <ul className="flex max-w-2xl flex-col gap-2 text-sm">
        {report.conversations.map((conversation) => (
          <li
            key={conversation.index}
            className="flex flex-wrap items-baseline gap-x-3"
          >
            <span className="font-medium">Conversa {conversation.index}</span>
            <span className="tabular-nums">
              {formatScore(conversation.score)}
            </span>
            <span className="text-muted-foreground">
              {pluralizeViolations(conversation.violations.length)}
            </span>
            {report.worstIndex === conversation.index && (
              <span className="text-muted-foreground">Pior conversa</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function ConversationProgress({ state }: { state: RunState }) {
  return (
    <ul className="flex max-w-2xl flex-col gap-2 text-sm">
      {indexes.map((index) => (
        <li key={index} className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-medium">Conversa {index}</span>
          <span className="text-muted-foreground">
            {conversationStatusLabels[state.conversations[index]]}
          </span>
        </li>
      ))}
    </ul>
  )
}
