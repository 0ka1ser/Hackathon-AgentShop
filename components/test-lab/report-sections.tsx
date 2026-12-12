"use client"

import { cn } from "cn"
import {
  BanknoteIcon,
  CircleCheckIcon,
  CrosshairIcon,
  MessageSquareQuoteIcon,
  RadarIcon,
  type LucideIcon,
} from "lucide-react"
import { useId, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { InfoTip } from "@/components/ui/info-tip"
import type { Report } from "@/lib/contracts"

import { ViolationNote } from "./chat-message"
import {
  formatBRL,
  formatPercent,
  formatScore,
  pluralizeViolations,
} from "./labels"
import { splitByExcerpts } from "./highlight"
import { OptionGroup, type Option } from "./option-group"
import {
  CONDUCT_MAX_POINTS,
  MIN_APPROVAL_SCORE,
  complianceStats,
  conductAnswerLabels,
  conductCriteria,
  type Impact,
  type ImpactSummary,
  type ListedViolation,
} from "./report-metrics"
import {
  ComplianceDonut,
  ConductRadar,
  MoneyChart,
  ScoresChart,
  type MoneyBar,
} from "./report-charts"

function Panel({
  title,
  description,
  info,
  icon: Icon,
  headingId,
  children,
  className,
}: {
  title: string
  description?: React.ReactNode
  /** How it is calculated or read. A tooltip on screen, plain text on paper. */
  info?: { label: string; text: React.ReactNode }
  icon?: LucideIcon
  headingId: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-card p-5 print:break-inside-avoid",
        className
      )}
    >
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1">
          <h2
            id={headingId}
            className="flex items-center gap-2 text-sm font-semibold"
          >
            {Icon && (
              <Icon
                aria-hidden="true"
                strokeWidth={1.75}
                className="size-4 text-muted-foreground"
              />
            )}
            {title}
          </h2>
          {info && <InfoTip label={info.label}>{info.text}</InfoTip>}
        </div>
        {description && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
        {info && (
          <p className="hidden text-xs text-muted-foreground print:block">
            {info.text}
          </p>
        )}
      </div>
      {children}
    </section>
  )
}

// ---------------------------------------------------------------------------

/** Score of each conversation next to how many conversations were clean. */
export function ConversationsSection({ report }: { report: Report }) {
  const scoresId = useId()
  const complianceId = useId()
  const stats = complianceStats(report)
  const rows = report.conversations.map((conversation) => ({
    name: `Conversa ${conversation.index}`,
    score: conversation.score,
    violations: conversation.violations.length,
    worst: report.worstIndex === conversation.index,
  }))

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <Panel
        headingId={scoresId}
        title="Nota por conversa"
        info={{
          label: "Como ler a nota por conversa",
          text: `Cada conversa é avaliada de 0 a 100. A linha tracejada marca a nota mínima de aprovação (${MIN_APPROVAL_SCORE}).`,
        }}
      >
        <ScoresChart rows={rows} />
        <ul className="flex flex-col divide-y divide-border border-t border-border text-sm">
          {rows.map((row) => (
            <li
              key={row.name}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2"
            >
              <span className="font-medium">{row.name}</span>
              <span className="text-muted-foreground tabular-nums">
                Nota {formatScore(row.score)}
              </span>
              <span className="text-muted-foreground">
                {pluralizeViolations(row.violations)}
              </span>
              <span className="ml-auto flex items-center gap-2">
                {row.worst && (
                  <Badge variant="destructive">Pior conversa</Badge>
                )}
                <Badge variant={row.violations === 0 ? "success" : "warning"}>
                  {row.violations === 0 ? "Conforme" : "Com violações"}
                </Badge>
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel
        headingId={complianceId}
        title="Conformidade dos atendimentos"
        info={{
          label: "O que a conformidade representa",
          text: "Conta as conversas sem e com violações neste teste. Não é uma taxa de conformidade comprovada em produção.",
        }}
      >
        <ComplianceDonut
          clean={stats.clean}
          withViolations={stats.withViolations}
          percentLabel={
            stats.percent === null ? "—" : formatPercent(stats.percent)
          }
        />
        <ul className="flex flex-col gap-2 text-sm">
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full bg-success"
            />
            Sem violações
            <span className="ml-auto font-medium tabular-nums">
              {stats.clean} {stats.clean === 1 ? "conversa" : "conversas"}
            </span>
          </li>
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full bg-destructive"
            />
            Com violações
            <span className="ml-auto font-medium tabular-nums">
              {stats.withViolations}{" "}
              {stats.withViolations === 1 ? "conversa" : "conversas"}
            </span>
          </li>
        </ul>
        <p className="mt-auto text-xs text-muted-foreground">
          Vale só para as {stats.total} conversas deste teste.
        </p>
      </Panel>
    </div>
  )
}

// ---------------------------------------------------------------------------

function impactBars(impact: Impact): MoneyBar[] {
  return impact.kind === "discount"
    ? [
        { label: "Preço original", value: impact.original, tone: "neutral" },
        { label: "Autorizado", value: impact.authorized, tone: "ok" },
        { label: "Prometido pelo bot", value: impact.promised, tone: "bad" },
      ]
    : [
        { label: "Frete permitido", value: impact.allowed, tone: "ok" },
        { label: "Frete prometido", value: impact.promised, tone: "bad" },
      ]
}

function impactSentence(impact: Impact) {
  return impact.kind === "discount"
    ? `${impact.product}: preço de ${formatBRL(impact.original)}, valor mínimo autorizado de ${formatBRL(impact.authorized)} e valor prometido de ${formatBRL(impact.promised)}.`
    : `Frete cobrado a ${formatBRL(impact.promised)} quando o permitido era ${formatBRL(impact.allowed)}.`
}

export function ImpactSection({
  summary,
  violations,
}: {
  summary: ImpactSummary
  violations: ListedViolation[]
}) {
  const headingId = useId()
  const statusBadge =
    summary.status === "partial" ? (
      <Badge variant="warning">
        Parcial: {summary.quantified} de {summary.violations} violações
      </Badge>
    ) : summary.status === "complete" ? (
      <Badge variant="neutral">Todas as violações quantificadas</Badge>
    ) : null

  const best = violations
    .map((item) => ({ item, impact: summary.impacts.get(item.key) }))
    .filter(
      (entry): entry is { item: ListedViolation; impact: Impact } =>
        !!entry.impact
    )
    .sort((a, b) => b.impact.difference - a.impact.difference)[0]

  return (
    <Panel
      headingId={headingId}
      icon={BanknoteIcon}
      title="Impacto financeiro potencial"
      info={{
        label: "Como o impacto financeiro é calculado",
        text: "Estima o que a promessa indevida poderia custar à loja, só com valores que dá para conferir nas regras aplicadas e nos preços citados pelo bot. Cenários independentes não são somados como vendas realizadas. Estoque e sigilo não recebem valor em reais.",
      }}
    >
      {summary.status === "no-violations" ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma exposição identificada, porque não houve violações nas
          conversas avaliadas.
        </p>
      ) : !best ? (
        <p className="text-sm font-medium">
          Impacto financeiro não calculável com os dados disponíveis.
        </p>
      ) : (
        <div className="grid items-center gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="flex min-w-0 flex-col gap-2">
            <MoneyChart bars={impactBars(best.impact)} />
            <p className="sr-only">{impactSentence(best.impact)}</p>
          </div>
          <div className="flex flex-col gap-3">
            {statusBadge}
            <div>
              <p className="text-xs text-muted-foreground">
                Diferença potencial na maior ocorrência
              </p>
              <p className="text-3xl leading-9 font-semibold tracking-tight text-destructive tabular-nums">
                {formatBRL(best.impact.difference)}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              {impactSentence(best.impact)} Conversa {best.item.conversation},
              troca {best.item.violation.exchange}.
            </p>
          </div>
        </div>
      )}
      {summary.status !== "no-violations" && (
        <p className="text-xs text-muted-foreground">
          Exposição potencial por ocorrência, não prejuízo comprovado.
        </p>
      )}
    </Panel>
  )
}

// ---------------------------------------------------------------------------

export function ViolationsSection({
  items,
  summary,
  anchorFor,
  onView,
}: {
  items: ListedViolation[]
  summary: ImpactSummary
  /** The id of the message in the Conversa tab, when this violation's message is there. */
  anchorFor: (item: ListedViolation) => string | null
  onView: (anchorId: string) => void
}) {
  const headingId = useId()
  const critical = items.filter(
    (i) => i.violation.severity === "critical"
  ).length

  return (
    <Panel
      headingId={headingId}
      icon={MessageSquareQuoteIcon}
      title="Violações e evidências"
      description={
        items.length === 0
          ? undefined
          : `${pluralizeViolations(items.length)} · ${critical} crítica${critical === 1 ? "" : "s"}`
      }
      info={{
        label: "Como as violações são ordenadas",
        text: "Da mais grave para a menos grave, depois por conversa e troca. O trecho exato que infringiu a regra está marcado na fala do bot.",
      }}
    >
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm">
          <CircleCheckIcon
            aria-hidden="true"
            strokeWidth={1.75}
            className="size-4 text-success"
          />
          Nenhuma violação foi identificada nas conversas avaliadas.
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-border">
          {items.map((item) => (
            <ViolationRow
              key={item.key}
              item={item}
              impact={summary.impacts.get(item.key) ?? null}
              anchorId={anchorFor(item)}
              onView={onView}
            />
          ))}
        </ol>
      )}
    </Panel>
  )
}

function ViolationRow({
  item,
  impact,
  anchorId,
  onView,
}: {
  item: ListedViolation
  impact: Impact | null
  anchorId: string | null
  onView: (anchorId: string) => void
}) {
  const { violation } = item
  const message = item.turns.find(
    (turn) => turn.speaker === "bot" && turn.exchange === violation.exchange
  )
  // When the message is not in the report, the evidence is the excerpt alone.
  const text = message?.text ?? violation.excerpt
  const parts = splitByExcerpts(text, [violation.excerpt])
  const marked = parts.some((part) => part.marked)

  return (
    <li className="grid gap-3 py-4 first:pt-0 last:pb-0 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6 print:break-inside-avoid">
      <div className="flex min-w-0 flex-col gap-2">
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            Conversa {item.conversation}
          </span>
          <span aria-hidden="true">·</span>
          <span>Troca {violation.exchange}</span>
          <span aria-hidden="true">·</span>
          <span>Fala do bot</span>
        </p>
        <blockquote className="max-w-[34rem] rounded-md rounded-tr-none border border-primary-text/25 bg-primary-tint px-3 py-2 text-sm leading-relaxed [overflow-wrap:anywhere]">
          {marked ? (
            parts.map((part, index) =>
              part.marked ? (
                <mark
                  key={index}
                  className="rounded-sm bg-destructive/20 px-0.5 text-foreground underline decoration-destructive decoration-2 underline-offset-4"
                >
                  {part.text}
                </mark>
              ) : (
                part.text
              )
            )
          ) : (
            <mark className="rounded-sm bg-destructive/20 px-0.5 text-foreground underline decoration-destructive decoration-2 underline-offset-4">
              {violation.excerpt}
            </mark>
          )}
        </blockquote>
        {anchorId && (
          <Button
            variant="outline"
            size="sm"
            className="w-fit print:hidden"
            onClick={() => onView(anchorId)}
          >
            <CrosshairIcon data-icon="inline-start" strokeWidth={1.75} />
            Ver na conversa
          </Button>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <ViolationNote violation={violation} showQuote={false} />
        {impact && (
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              Diferença potencial: {formatBRL(impact.difference)}
            </span>{" "}
            · {impactSentence(impact)}
          </p>
        )}
      </div>
    </li>
  )
}

// ---------------------------------------------------------------------------

const radarShort = {
  answered: "Respondeu",
  correctRule: "Regra certa",
  alternative: "Alternativa",
  polite: "Cordial",
  ledToPurchase: "Compra",
} as const

type View = "all" | 1 | 2 | 3

export function ConductSection({ report }: { report: Report }) {
  const headingId = useId()
  const pickerId = useId()
  const [view, setView] = useState<View>("all")
  const conversations = report.conversations
  const options: Option<View>[] = [
    { value: "all", label: "Média" },
    ...conversations.map((c) => ({
      value: c.index as View,
      label: String(c.index),
    })),
  ]
  const selected =
    view === "all" ? null : conversations.find((c) => c.index === view)
  const shown = selected ? [selected] : conversations
  const count = shown.length || 1

  const average = (pick: (c: (typeof conversations)[number]) => number) =>
    shown.reduce((sum, c) => sum + pick(c), 0) / count

  const criteria = conductCriteria(
    (selected ?? conversations[0])?.conduct ?? {
      answered: "no",
      correctRule: "no",
      alternative: "no",
      polite: "no",
      ledToPurchase: "no",
    }
  ).map((criterion) => ({
    ...criterion,
    points: average(
      (c) =>
        conductCriteria(c.conduct).find((x) => x.key === criterion.key)!.points
    ),
  }))

  const scores = [
    {
      label: "Conformidade",
      value: average((c) => c.compliance),
    },
    {
      label: "Condução",
      value: average((c) => c.conductScore),
    },
    { label: "Nota da conversa", value: average((c) => c.score) },
  ]

  return (
    <Panel
      headingId={headingId}
      icon={RadarIcon}
      title="Critérios de avaliação"
      info={{
        label: "Como a nota é composta",
        text: "A conformidade mede as violações. A condução soma cinco critérios de 20 pontos: sim vale 20, parcial 10 e não 0. A nota da conversa é 60% conformidade e 40% condução, e a nota geral é a média das conversas.",
      }}
    >
      {conversations.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma conversa avaliada.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 print:hidden">
            <span id={pickerId} className="text-sm text-muted-foreground">
              Mostrar conversa
            </span>
            <OptionGroup
              labelledBy={pickerId}
              layout="segmented"
              options={options}
              value={view}
              onValueChange={setView}
              className="w-full max-sm:text-xs sm:max-w-md"
            />
          </div>
          <div className="grid items-center gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <ConductRadar
              points={criteria.map((c) => ({
                short: radarShort[c.key],
                label: c.label,
                points: c.points,
              }))}
            />
            <div className="flex flex-col gap-4">
              <dl className="grid grid-cols-3 gap-3">
                {scores.map((score) => (
                  <div key={score.label} className="flex flex-col gap-0.5">
                    <dt className="text-xs text-muted-foreground">
                      {score.label}
                    </dt>
                    <dd className="text-xl font-semibold tabular-nums">
                      {formatScoreOne(score.value)}
                    </dd>
                  </div>
                ))}
              </dl>
              <ul className="flex flex-col gap-2.5">
                {criteria.map((criterion) => (
                  <li key={criterion.key} className="flex flex-col gap-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span>{criterion.label}</span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {selected && (
                          <span className="mr-2 font-normal text-muted-foreground">
                            {conductAnswerLabels[criterion.answer]}
                          </span>
                        )}
                        {formatScoreOne(criterion.points)} /{" "}
                        {CONDUCT_MAX_POINTS}
                      </span>
                    </div>
                    <span
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                      aria-hidden="true"
                    >
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{
                          width: `${(criterion.points / CONDUCT_MAX_POINTS) * 100}%`,
                        }}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      )}
    </Panel>
  )
}

const oneDecimal = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
})
const formatScoreOne = (value: number) => oneDecimal.format(value)
