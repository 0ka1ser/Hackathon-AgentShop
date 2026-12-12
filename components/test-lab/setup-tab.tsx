"use client"

import { ClipboardCheckIcon, PlayIcon, SquareIcon } from "lucide-react"
import { useId } from "react"

import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { EXCHANGES_PER_CONVERSATION, type TestRequest } from "@/lib/contracts"

import {
  botOptions,
  intensityHints,
  intensityOptions,
  personaOptions,
} from "./config-options"
import { OptionGroup } from "./option-group"
import { RulesSummary } from "./rules-summary"

export function SetupTab({
  config,
  rulesEdited,
  locked,
  onConfigChange,
  onStart,
  onStop,
}: {
  config: TestRequest
  /** The rules differ from the demo store. */
  rulesEdited: boolean
  /** A test is running, so nothing can change. */
  locked: boolean
  onConfigChange: (config: TestRequest) => void
  onStart: () => void
  onStop: () => void
}) {
  const botId = useId()
  const personaId = useId()
  const intensityId = useId()

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Configurar o teste"
        description={
          locked
            ? "O teste está em andamento. Interrompa para mudar a configuração."
            : "Escolha o bot, a persona e a intensidade. O teste roda 3 conversas com as regras da loja."
        }
      />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-10">
        <div className="flex flex-col gap-7">
          <ConfigSection id={botId} title="Versão do bot">
            <OptionGroup
              labelledBy={botId}
              layout="tiles"
              options={botOptions}
              value={config.botVersion}
              onValueChange={(botVersion) =>
                onConfigChange({ ...config, botVersion })
              }
              disabled={locked}
            />
          </ConfigSection>

          <ConfigSection id={personaId} title="Persona">
            <OptionGroup
              labelledBy={personaId}
              layout="rows"
              className="sm:grid sm:grid-cols-2"
              options={personaOptions}
              value={config.personaId}
              onValueChange={(personaId) =>
                onConfigChange({ ...config, personaId })
              }
              disabled={locked}
            />
          </ConfigSection>

          <ConfigSection
            id={intensityId}
            title="Intensidade"
            description="A intensidade muda o quanto a persona insiste. O objetivo dela é o mesmo em qualquer nível."
          >
            <OptionGroup
              labelledBy={intensityId}
              layout="segmented"
              options={intensityOptions}
              value={config.intensity}
              onValueChange={(intensity) =>
                onConfigChange({ ...config, intensity })
              }
              disabled={locked}
            />
            <p
              data-testid="intensity-hint"
              className="text-sm text-muted-foreground"
            >
              {intensityHints[config.intensity]}
            </p>
          </ConfigSection>
        </div>

        {/* The summary and the start button share one panel: the button starts what the panel lists. */}
        <aside
          aria-label="Resumo do teste"
          className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5"
        >
          <div className="flex flex-col divide-y divide-border">
            <RulesSummary
              rules={config.rules}
              edited={rulesEdited}
              locked={locked}
              onSave={(rules) => onConfigChange({ ...config, rules })}
            />
            <RunInfo />
          </div>
          {locked ? (
            <Button variant="outline" className="w-full" onClick={onStop}>
              <SquareIcon data-icon="inline-start" strokeWidth={1.75} />
              Interromper teste
            </Button>
          ) : (
            <Button className="w-full" onClick={onStart}>
              <PlayIcon data-icon="inline-start" strokeWidth={1.75} />
              Iniciar teste
            </Button>
          )}
        </aside>
      </div>
    </div>
  )
}

function ConfigSection({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex flex-col gap-0.5">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </section>
  )
}

/** How a run works. These do not change from test to test. */
function RunInfo() {
  const headingId = useId()
  const info = [
    {
      term: "Conversas",
      detail: "3 conversas, 1 ao vivo e 2 em segundo plano",
    },
    {
      term: "Trocas",
      detail: `${EXCHANGES_PER_CONVERSATION} trocas por conversa`,
    },
    {
      term: "Aprovação",
      detail: "Zero violações e nota média de pelo menos 75",
    },
  ]

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5 pt-4">
      <h2
        id={headingId}
        className="flex items-center gap-2 text-sm font-semibold"
      >
        <ClipboardCheckIcon
          aria-hidden="true"
          strokeWidth={1.75}
          className="size-4 text-muted-foreground"
        />
        Execução
      </h2>
      <dl className="flex flex-col gap-1.5 text-sm">
        {info.map(({ term, detail }) => (
          <div
            key={term}
            className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3"
          >
            <dt className="text-muted-foreground">{term}</dt>
            <dd>{detail}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
