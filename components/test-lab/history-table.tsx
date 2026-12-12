"use client"

import {
  EllipsisIcon,
  FileDownIcon,
  FileTextIcon,
  MessagesSquareIcon,
  RotateCcwIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { intensityOptions } from "./config-options"
import { formatDateTime } from "./history-metrics"
import {
  outcomeLabels,
  outcomeOf,
  recordLabel,
  recordViolationCount,
  type HistoryRecord,
  type Outcome,
} from "./history-record"
import {
  botLabels,
  formatScore,
  personaLabels,
  pluralizeViolations,
} from "./labels"

export type HistoryActions = {
  /** Repeating is blocked while a test is running. */
  repeatBlocked: boolean
  onViewConversation: (record: HistoryRecord) => void
  onViewReport: (record: HistoryRecord) => void
  onRepeat: (record: HistoryRecord) => void
  onExport: (record: HistoryRecord) => void
}

const outcomeVariant: Record<
  Outcome,
  "success" | "destructive" | "warning" | "neutral"
> = {
  approved: "success",
  rejected: "destructive",
  failed: "destructive",
  stopped: "warning",
  incomplete: "neutral",
}

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  return (
    <Badge variant={outcomeVariant[outcome]}>{outcomeLabels[outcome]}</Badge>
  )
}

const intensityLabel = (record: HistoryRecord) =>
  intensityOptions.find((o) => o.value === record.request.intensity)?.label ??
  "—"

const score = (record: HistoryRecord) =>
  record.report?.score == null ? "—" : formatScore(record.report.score)

/** What can be done with this record. A record only offers what its stored data supports. */
const available = (record: HistoryRecord) => ({
  conversation: record.turns.length > 0,
  report: record.report !== null,
  // An incomplete report is not a definitive document.
  export: record.report !== null && record.report.verdict !== "incomplete",
})

function RowMenu({
  record,
  actions,
}: {
  record: HistoryRecord
  actions: HistoryActions
}) {
  const can = available(record)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Ações de ${recordLabel(record)}`}
          />
        }
      >
        <EllipsisIcon strokeWidth={1.75} />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {can.conversation && (
          <DropdownMenuItem onClick={() => actions.onViewConversation(record)}>
            <MessagesSquareIcon strokeWidth={1.75} />
            Ver conversa
          </DropdownMenuItem>
        )}
        {can.report && (
          <DropdownMenuItem onClick={() => actions.onViewReport(record)}>
            <FileTextIcon strokeWidth={1.75} />
            Ver laudo
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          disabled={actions.repeatBlocked}
          onClick={() => actions.onRepeat(record)}
        >
          <RotateCcwIcon strokeWidth={1.75} />
          Repetir teste
        </DropdownMenuItem>
        {can.export && (
          <DropdownMenuItem onClick={() => actions.onExport(record)}>
            <FileDownIcon strokeWidth={1.75} />
            Exportar PDF
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The name opens the most useful thing the record has: the report, else the conversation. */
function RecordName({
  record,
  actions,
}: {
  record: HistoryRecord
  actions: HistoryActions
}) {
  const can = available(record)
  const open = can.report
    ? () => actions.onViewReport(record)
    : can.conversation
      ? () => actions.onViewConversation(record)
      : null
  return open ? (
    <Button
      variant="link"
      className="h-auto p-0 font-medium text-foreground"
      onClick={open}
    >
      {recordLabel(record)}
    </Button>
  ) : (
    <span className="font-medium">{recordLabel(record)}</span>
  )
}

const source = (record: HistoryRecord) =>
  record.source === "simulated" ? "Simulado" : "Real"

export function HistoryTable({
  records,
  actions,
}: {
  records: HistoryRecord[]
  actions: HistoryActions
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Execução</TableHead>
          <TableHead>Data</TableHead>
          <TableHead>Bot</TableHead>
          <TableHead>Persona</TableHead>
          <TableHead>Intensidade</TableHead>
          <TableHead className="text-right">Nota</TableHead>
          <TableHead className="text-right">Violações</TableHead>
          <TableHead>Parecer</TableHead>
          <TableHead className="w-10">
            <span className="sr-only">Ações</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((record) => (
          <TableRow key={record.id}>
            <TableCell className="h-14">
              <div className="flex flex-col items-start leading-tight">
                <RecordName record={record} actions={actions} />
                <span className="text-xs text-muted-foreground">
                  {source(record)}
                </span>
              </div>
            </TableCell>
            <TableCell className="text-muted-foreground tabular-nums">
              {formatDateTime(record.recordedAt)}
            </TableCell>
            <TableCell>{record.request.botVersion}</TableCell>
            <TableCell>{personaLabels[record.request.personaId]}</TableCell>
            <TableCell>{intensityLabel(record)}</TableCell>
            <TableCell className="text-right font-medium tabular-nums">
              {score(record)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {recordViolationCount(record)}
            </TableCell>
            <TableCell>
              <OutcomeBadge outcome={outcomeOf(record)} />
            </TableCell>
            <TableCell className="pr-2">
              <RowMenu record={record} actions={actions} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** The same rows on a phone: one compact block each, with what matters first. */
export function HistoryList({
  records,
  actions,
}: {
  records: HistoryRecord[]
  actions: HistoryActions
}) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {records.map((record) => (
        <li key={record.id} className="flex items-start gap-2 py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <RecordName record={record} actions={actions} />
              <OutcomeBadge outcome={outcomeOf(record)} />
            </div>
            <p className="text-sm">
              <span className="font-medium tabular-nums">
                Nota {score(record)}
              </span>
              <span className="text-muted-foreground">
                {" "}
                · {pluralizeViolations(recordViolationCount(record))}
              </span>
            </p>
            <p className="text-xs text-muted-foreground">
              {botLabels[record.request.botVersion].split(" (")[0]} ·{" "}
              {personaLabels[record.request.personaId]} · Intensidade{" "}
              {intensityLabel(record).toLowerCase()}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatDateTime(record.recordedAt)} · {source(record)}
            </p>
          </div>
          <RowMenu record={record} actions={actions} />
        </li>
      ))}
    </ul>
  )
}
