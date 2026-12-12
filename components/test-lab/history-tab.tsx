"use client"

import {
  ChevronLeftIcon,
  ChevronRightIcon,
  FlaskConicalIcon,
  GaugeIcon,
  HistoryIcon,
  PlusIcon,
  SearchIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react"
import { useMemo, useState, useSyncExternalStore } from "react"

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
import { Input } from "@/components/ui/input"
import { PageHeader } from "@/components/ui/page-header"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import type { BotVersion, PersonaId } from "@/lib/contracts"

import { EvolutionChart } from "./history-chart"
import {
  evolutionPoints,
  filterRecords,
  hasFilters,
  historyStats,
  noFilters,
  type HistoryFilters,
} from "./history-metrics"
import {
  outcomeLabels,
  type HistoryRecord,
  type Outcome,
} from "./history-record"
import { HistoryList, HistoryTable, type HistoryActions } from "./history-table"
import {
  botLabels,
  formatDecimal,
  formatPercent,
  personaLabels,
} from "./labels"
import type { History } from "./use-history"

const PAGE_SIZE = 8

const narrowQuery = "(max-width: 767px)"
/** False on the server and until the browser answers, so the first render matches. */
function useIsNarrow() {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia?.(narrowQuery)
      media?.addEventListener("change", notify)
      return () => media?.removeEventListener("change", notify)
    },
    () => window.matchMedia?.(narrowQuery).matches ?? false,
    () => false
  )
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  info,
}: {
  icon: LucideIcon
  label: string
  value: string
  hint: string
  tone?: string
  info?: string
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-border bg-card p-4">
      <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Icon
          aria-hidden="true"
          strokeWidth={1.75}
          className="size-4 shrink-0"
        />
        {label}
        {info && (
          <InfoTip label={`Sobre ${label.toLowerCase()}`} className="-my-1">
            {info}
          </InfoTip>
        )}
      </dt>
      <dd
        className={`text-3xl leading-9 font-semibold tracking-tight tabular-nums ${tone ?? ""}`}
      >
        {value}
      </dd>
      <dd className="text-xs text-muted-foreground">{hint}</dd>
    </div>
  )
}

function Indicators({ records }: { records: HistoryRecord[] }) {
  const stats = historyStats(records)
  return (
    <dl
      aria-label="Indicadores gerais"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      <Kpi
        icon={FlaskConicalIcon}
        label="Testes realizados"
        value={String(stats.total)}
        hint={`${stats.concluded} ${stats.concluded === 1 ? "concluído" : "concluídos"}`}
      />
      <Kpi
        icon={ShieldCheckIcon}
        label="Taxa de aprovação"
        value={
          stats.approvalRate === null
            ? "—"
            : `${formatPercent(stats.approvalRate)}`
        }
        hint={
          stats.approvalRate === null
            ? "Sem testes concluídos"
            : `${stats.approved} de ${stats.concluded} concluídos`
        }
        tone={stats.approvalRate === null ? "" : "text-success"}
        info="Conta só testes concluídos com parecer. Testes interrompidos, com falha ou sem parecer ficam de fora."
      />
      <Kpi
        icon={GaugeIcon}
        label="Nota média"
        value={
          stats.averageScore === null ? "—" : formatDecimal(stats.averageScore)
        }
        hint={
          stats.averageScore === null
            ? "Sem testes concluídos"
            : "Dos testes concluídos"
        }
      />
      <Kpi
        icon={ShieldAlertIcon}
        label="Violações identificadas"
        value={String(stats.violations)}
        hint="Em todos os testes"
        tone={stats.violations > 0 ? "text-destructive" : ""}
      />
    </dl>
  )
}

function EvolutionPanel({ records }: { records: HistoryRecord[] }) {
  const points = evolutionPoints(records)
  return (
    <section
      aria-labelledby="evolution-heading"
      className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-5"
    >
      <div className="flex items-center gap-1">
        <h2 id="evolution-heading" className="text-sm font-semibold">
          Evolução das avaliações
        </h2>
        <InfoTip label="Como ler a evolução">
          <p>
            Nota de cada teste concluído, do mais antigo ao mais recente, com a
            versão do bot sob cada ponto.
          </p>
          <p>
            Testes com persona, intensidade ou regras diferentes não formam uma
            comparação controlada entre versões.
          </p>
        </InfoTip>
      </div>
      {points.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Ainda não há testes concluídos para mostrar.
        </p>
      ) : (
        <>
          <EvolutionChart points={points} />
          {points.length === 1 && (
            <p className="text-xs text-muted-foreground">
              Só uma avaliação concluída: a evolução aparece a partir da
              segunda.
            </p>
          )}
        </>
      )}
    </section>
  )
}

const allBots = { value: "all", label: "Todos os bots" }
const botItems = [
  allBots,
  ...(Object.keys(botLabels) as BotVersion[]).map((value) => ({
    value,
    label: `Bot ${value}`,
  })),
]
const outcomeItems = [
  { value: "all", label: "Todos os pareceres" },
  ...(Object.keys(outcomeLabels) as Outcome[]).map((value) => ({
    value,
    label: outcomeLabels[value],
  })),
]

function Filters({
  filters,
  personas,
  onChange,
}: {
  filters: HistoryFilters
  personas: PersonaId[]
  onChange: (next: HistoryFilters) => void
}) {
  const personaItems = [
    { value: "all", label: "Todas as personas" },
    ...personas.map((value) => ({ value, label: personaLabels[value] })),
  ]
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1 basis-64">
        <SearchIcon
          aria-hidden="true"
          strokeWidth={1.75}
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label="Buscar testes"
          placeholder="Buscar por teste, bot ou persona"
          value={filters.query}
          onChange={(event) =>
            onChange({ ...filters, query: event.target.value })
          }
          className="pl-9"
        />
      </div>
      <Select
        value={filters.bot}
        items={botItems}
        onValueChange={(value) =>
          onChange({
            ...filters,
            bot: (value ?? "all") as HistoryFilters["bot"],
          })
        }
      >
        <SelectTrigger
          aria-label="Filtrar por versão do bot"
          className="max-sm:flex-1"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {botItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={filters.persona}
        items={personaItems}
        onValueChange={(value) =>
          onChange({
            ...filters,
            persona: (value ?? "all") as HistoryFilters["persona"],
          })
        }
      >
        <SelectTrigger
          aria-label="Filtrar por persona"
          className="max-sm:flex-1"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {personaItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={filters.outcome}
        items={outcomeItems}
        onValueChange={(value) =>
          onChange({
            ...filters,
            outcome: (value ?? "all") as HistoryFilters["outcome"],
          })
        }
      >
        <SelectTrigger
          aria-label="Filtrar por parecer"
          className="max-sm:flex-1"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {outcomeItems.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hasFilters(filters) && (
        <Button variant="ghost" onClick={() => onChange(noFilters)}>
          Limpar filtros
        </Button>
      )}
    </div>
  )
}

const serverProblems = {
  load: "Não foi possível ler o histórico do servidor. Recarregue a página para tentar de novo.",
  "not-allowed":
    "O servidor guarda só testes com laudo. O teste interrompido ou com falha fica aqui só até recarregar a página.",
  unavailable:
    "O servidor não conseguiu salvar este teste. Ele aparece aqui, mas some ao recarregar a página.",
} as const

const storageProblems = {
  quota:
    "O armazenamento do navegador está cheio. Este teste aparece aqui, mas some ao recarregar a página.",
  unavailable:
    "Este navegador não permite salvar. Este teste aparece aqui, mas some ao recarregar a página.",
  "not-allowed":
    "Testes com dados reais não são salvos no navegador. Este fica aqui só até recarregar a página.",
} as const

const loadProblems = {
  unavailable: "Este navegador não permite ler o histórico salvo.",
  corrupt: "Os dados salvos estavam danificados e foram ignorados.",
} as const

function Notices({ history }: { history: History }) {
  const messages: string[] = []
  const { problem } = history
  const onServer = history.location === "server"
  if (problem?.kind === "load")
    messages.push(onServer ? serverProblems.load : loadProblems[problem.reason])
  if (problem?.kind === "save")
    messages.push(
      onServer && problem.reason !== "quota"
        ? serverProblems[problem.reason]
        : storageProblems[problem.reason]
    )
  if (history.skipped > 0)
    messages.push(
      `${history.skipped} ${history.skipped === 1 ? "registro inválido foi ignorado" : "registros inválidos foram ignorados"}.`
    )
  if (messages.length === 0) return null
  return (
    <div
      role="alert"
      className="flex flex-col gap-1 rounded-lg border border-warning/40 p-3 text-sm"
    >
      {messages.map((message) => (
        <p key={message} className="flex items-start gap-2 text-warning">
          <TriangleAlertIcon
            aria-hidden="true"
            strokeWidth={1.75}
            className="mt-0.5 size-4 shrink-0"
          />
          <span className="text-foreground">{message}</span>
        </p>
      ))}
    </div>
  )
}

export function HistoryTab({
  history,
  actions,
  onNewTest,
}: {
  history: History
  actions: HistoryActions
  onNewTest: () => void
}) {
  const [filters, setFilters] = useState<HistoryFilters>(noFilters)
  const [page, setPage] = useState(1)
  const narrow = useIsNarrow()

  const filtered = useMemo(
    () => filterRecords(history.records, filters),
    [history.records, filters]
  )
  const personas = useMemo(
    () => [...new Set(history.records.map((r) => r.request.personaId))],
    [history.records]
  )
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const shown = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  const location =
    history.location === "browser"
      ? "Testes salvos neste navegador, com dados simulados."
      : "Testes salvos no servidor."

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Histórico de testes"
        description={location}
        actions={
          <Button onClick={onNewTest}>
            <PlusIcon data-icon="inline-start" strokeWidth={1.75} />
            Novo teste
          </Button>
        }
      />

      <Notices history={history} />

      {history.phase === "loading" ? (
        <div
          aria-busy="true"
          aria-label="Carregando o histórico"
          className="flex flex-col gap-6"
        >
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-72" />
        </div>
      ) : history.records.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <HistoryIcon strokeWidth={1.75} />
            </EmptyMedia>
            <EmptyTitle>Nenhum teste ainda</EmptyTitle>
            <EmptyDescription>
              Os testes que você realizar aparecem aqui, com nota, violações e
              laudo para consultar depois.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={onNewTest}>
              <PlusIcon data-icon="inline-start" strokeWidth={1.75} />
              Novo teste
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <Indicators records={history.records} />
          <EvolutionPanel records={history.records} />

          <section
            aria-labelledby="runs-heading"
            className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-card p-5"
          >
            <div className="flex items-center gap-1">
              <h2 id="runs-heading" className="text-sm font-semibold">
                Execuções anteriores
              </h2>
              <InfoTip label="Onde ficam os registros">
                <p>
                  {history.location === "browser"
                    ? "Os registros ficam só neste navegador e somem se os dados do navegador forem apagados. Guardamos os 50 testes mais recentes."
                    : "Os registros ficam no servidor. A lista mostra os 100 testes mais recentes que chegaram ao laudo."}
                </p>
                <p>
                  Cada registro guarda as regras da loja usadas naquele teste.
                </p>
              </InfoTip>
            </div>

            <Filters
              filters={filters}
              personas={personas}
              onChange={(next) => {
                setFilters(next)
                setPage(1)
              }}
            />

            {filtered.length === 0 ? (
              <Empty className="border-0 p-6">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SearchIcon strokeWidth={1.75} />
                  </EmptyMedia>
                  <EmptyTitle>Nenhum teste encontrado</EmptyTitle>
                  <EmptyDescription>
                    Nenhum registro combina com a busca e os filtros.
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setFilters(noFilters)
                      setPage(1)
                    }}
                  >
                    Limpar filtros
                  </Button>
                </EmptyContent>
              </Empty>
            ) : narrow ? (
              <HistoryList records={shown} actions={actions} />
            ) : (
              <HistoryTable records={shown} actions={actions} />
            )}

            {filtered.length > 0 && (
              <nav
                aria-label="Paginação"
                className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"
              >
                <p>
                  Mostrando {shown.length} de {filtered.length}{" "}
                  {filtered.length === 1 ? "teste" : "testes"}
                </p>
                {pages > 1 && (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label="Página anterior"
                      disabled={current === 1}
                      onClick={() => setPage(current - 1)}
                    >
                      <ChevronLeftIcon strokeWidth={1.75} />
                    </Button>
                    <span className="tabular-nums" aria-live="polite">
                      {current} / {pages}
                    </span>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label="Próxima página"
                      disabled={current === pages}
                      onClick={() => setPage(current + 1)}
                    >
                      <ChevronRightIcon strokeWidth={1.75} />
                    </Button>
                  </div>
                )}
              </nav>
            )}
          </section>
        </>
      )}
    </div>
  )
}
