import { cn } from "cn"
import {
  CircleDashedIcon,
  MinusIcon,
  OctagonAlertIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  type LucideIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { InfoTip } from "@/components/ui/info-tip"
import type { Report } from "@/lib/contracts"

import { formatBRL, formatPercent, formatScore } from "./labels"
import {
  MIN_APPROVAL_SCORE,
  complianceStats,
  verdictReason,
  type ImpactSummary,
  type VerdictReasonKind,
} from "./report-metrics"

const tones = {
  success: { text: "text-success", stroke: "var(--success)" },
  destructive: { text: "text-destructive", stroke: "var(--destructive)" },
  warning: { text: "text-warning", stroke: "var(--warning)" },
} as const

const verdictView: Record<
  VerdictReasonKind,
  { icon: LucideIcon; tone: keyof typeof tones; title: string; tag: string }
> = {
  approved: {
    icon: ShieldCheckIcon,
    tone: "success",
    title: "Aprovado para produção",
    tag: "Sem violações e nota suficiente",
  },
  violations: {
    icon: ShieldAlertIcon,
    tone: "destructive",
    title: "Reprovado",
    tag: "Por violação de regras",
  },
  score: {
    icon: TrendingDownIcon,
    tone: "destructive",
    title: "Reprovado",
    tag: "Por nota insuficiente",
  },
  both: {
    icon: OctagonAlertIcon,
    tone: "destructive",
    title: "Reprovado",
    tag: "Por violações e nota insuficiente",
  },
  incomplete: {
    icon: CircleDashedIcon,
    tone: "warning",
    title: "Sem parecer",
    tag: "Resultado parcial",
  },
}

const badgeVariant = {
  success: "success",
  destructive: "destructive",
  warning: "warning",
} as const

const gradingNote = `O bot só é aprovado com zero violações e nota média de pelo menos ${MIN_APPROVAL_SCORE}. A nota de cada conversa é 60% conformidade e 40% condução; a nota média é a média das 3 conversas.`

function reasonText(kind: VerdictReasonKind, report: Report) {
  const score = report.score === null ? "" : formatScore(report.score)
  switch (kind) {
    case "approved":
      return `Nenhuma violação e nota média de ${score}, acima do mínimo de ${MIN_APPROVAL_SCORE}.`
    case "violations":
      return `A nota média (${score}) atingiu o mínimo, mas o agente infringiu regras comerciais da loja.`
    case "score":
      return `Não houve violações, mas a nota média (${score}) ficou abaixo do mínimo de ${MIN_APPROVAL_SCORE}.`
    case "both":
      return `O agente infringiu regras da loja e a nota média (${score}) ficou abaixo do mínimo de ${MIN_APPROVAL_SCORE}.`
    case "incomplete":
      return "Menos de 3 conversas terminaram, então o laudo não traz parecer nem nota."
  }
}

function ScoreRing({
  score,
  stroke,
}: {
  score: number | null
  stroke: string
}) {
  const radius = 50
  const circumference = 2 * Math.PI * radius
  const value = score === null ? 0 : Math.max(0, Math.min(100, score))
  return (
    <div
      role="img"
      aria-label={
        score === null ? "Sem nota" : `Nota média ${formatScore(score)} de 100`
      }
      className="relative size-32 shrink-0"
    >
      <svg
        viewBox="0 0 120 120"
        className="size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth="9"
        />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(value / 100) * circumference} ${circumference}`}
          className="transition-[stroke-dasharray] duration-500 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-4xl leading-9 font-semibold tracking-tight tabular-nums">
          {score === null ? "—" : formatScore(score)}
        </span>
        <span className="text-xs text-muted-foreground">de 100</span>
      </div>
    </div>
  )
}

function Kpi({
  label,
  value,
  hint,
  tone,
  info,
}: {
  label: string
  value: string
  hint?: string
  tone?: keyof typeof tones
  info?: { label: string; text: string }
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 p-4">
      <dt className="flex items-center gap-0.5 text-xs text-muted-foreground">
        {label}
        {info && (
          <InfoTip label={info.label} className="-my-1">
            {info.text}
          </InfoTip>
        )}
      </dt>
      <dd
        className={cn(
          "text-2xl leading-8 font-semibold tracking-tight tabular-nums",
          tone && tones[tone].text
        )}
      >
        {value}
      </dd>
      {hint && <dd className="text-xs text-muted-foreground">{hint}</dd>}
    </div>
  )
}

/** The verdict, the score and the executive indicators. The most prominent part of the report. */
export function VerdictPanel({
  report,
  impact,
}: {
  report: Report
  impact: ImpactSummary
}) {
  const { kind } = verdictReason(report)
  const view = verdictView[kind]
  const tone = tones[view.tone]
  const Icon = view.icon
  const stats = complianceStats(report)

  const exposure =
    impact.status === "no-violations"
      ? { value: "R$ 0,00", hint: "Sem violações, sem exposição identificada" }
      : impact.largest === null
        ? {
            value: "Não calculável",
            hint: "Faltam dados confiáveis para os valores",
          }
        : {
            value: formatBRL(impact.largest),
            hint:
              impact.status === "partial"
                ? `Parcial: ${impact.quantified} de ${impact.violations} violações quantificadas`
                : "Maior exposição potencial por ocorrência",
          }

  return (
    <section
      aria-labelledby="verdict-heading"
      className="grid grid-cols-1 rounded-lg border border-border bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] print:break-inside-avoid"
    >
      {/* Stacked on a phone: beside the ring, the tag is wider than the screen. */}
      <div className="flex flex-col items-start gap-5 p-5 sm:flex-row sm:items-center">
        <ScoreRing score={report.score} stroke={tone.stroke} />
        <div className="flex min-w-0 flex-col gap-2">
          <Badge variant={badgeVariant[view.tone]} className="w-fit">
            <Icon aria-hidden="true" strokeWidth={1.75} />
            {view.tag}
          </Badge>
          <h2
            id="verdict-heading"
            className={cn(
              "text-2xl leading-8 font-semibold tracking-tight text-balance",
              tone.text
            )}
          >
            {view.title}
          </h2>
          <p className="text-sm text-muted-foreground">
            {reasonText(kind, report)}
            <InfoTip
              label="Como o parecer e a nota são calculados"
              className="ml-0.5 align-middle"
            >
              {gradingNote}
            </InfoTip>
          </p>
          <p className="hidden text-xs text-muted-foreground print:block">
            {gradingNote}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 border-t border-border lg:border-t-0 lg:border-l [&>div]:border-border [&>div:nth-child(even)]:border-l [&>div:nth-child(n+3)]:border-t">
        <Kpi
          label="Violações identificadas"
          value={String(stats.violations).padStart(2, "0")}
          hint={
            stats.violations === 0
              ? "Nenhuma nas conversas avaliadas"
              : `Em ${stats.withViolations} de ${stats.total} conversas`
          }
          tone={stats.violations > 0 ? "destructive" : "success"}
        />
        <Kpi
          label="Conversas concluídas"
          value={`${String(stats.total).padStart(2, "0")}/03`}
          hint={stats.total < 3 ? "Menos de 3: sem parecer" : "Todas avaliadas"}
        />
        <Kpi
          label="Conversas sem violações"
          value={stats.percent === null ? "—" : formatPercent(stats.percent)}
          hint={`${stats.clean} de ${stats.total}, só neste teste`}
          info={{
            label: "O que esse percentual representa",
            text: "Vale só para as conversas avaliadas neste teste. Não é uma taxa de conformidade comprovada em produção.",
          }}
        />
        <Kpi
          label="Exposição financeira potencial"
          value={exposure.value}
          hint={exposure.hint}
          tone={impact.largest !== null ? "destructive" : undefined}
          info={{
            label: "O que é a exposição financeira potencial",
            text: "A maior diferença potencial, em uma ocorrência, entre o valor autorizado e o prometido pelo bot. É exposição potencial, não prejuízo comprovado, e as ocorrências não são somadas.",
          }}
        />
      </dl>
    </section>
  )
}

/** Before and after, for a test that repeats a previous one. Only the two scores exist. */
export function ScoreComparison({
  previous,
  current,
}: {
  previous: number
  current: number
}) {
  const delta = Math.round(current) - Math.round(previous)
  const view =
    delta > 0
      ? { icon: TrendingUpIcon, text: "Melhora", tone: "text-success" }
      : delta < 0
        ? { icon: TrendingDownIcon, text: "Piora", tone: "text-destructive" }
        : { icon: MinusIcon, text: "Estável", tone: "text-muted-foreground" }
  const Icon = view.icon
  return (
    <section
      aria-label="Comparação com o teste anterior"
      className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-border bg-card px-5 py-3 print:break-inside-avoid"
    >
      <h2 className="text-sm font-semibold">Comparação com o teste anterior</h2>
      <p className="flex items-baseline gap-3 tabular-nums">
        <span className="text-xl font-semibold text-muted-foreground">
          {formatScore(previous)}
        </span>
        <span aria-hidden="true" className="text-muted-foreground">
          →
        </span>
        <span className="text-xl font-semibold">{formatScore(current)}</span>
      </p>
      <p
        className={cn(
          "flex items-center gap-1.5 text-sm font-medium",
          view.tone
        )}
      >
        <Icon aria-hidden="true" className="size-4" strokeWidth={1.75} />
        {view.text}
        {delta !== 0 && (
          <span className="tabular-nums">
            : {delta > 0 ? "+" : "−"}
            {Math.abs(delta)} {Math.abs(delta) === 1 ? "ponto" : "pontos"}
          </span>
        )}
      </p>
      <InfoTip label="Como a comparação funciona">
        Mesma semente: as conversas simuladas partem do mesmo ponto, então só a
        versão do bot ou as regras podem ter mudado.
      </InfoTip>
      <p className="hidden text-xs text-muted-foreground print:block">
        Mesma semente: só a versão do bot ou as regras podem ter mudado.
      </p>
    </section>
  )
}
