import { ArrowLeftIcon, HistoryIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

import { formatDateTime } from "./history-metrics"
import { recordLabel, type HistoryRecord } from "./history-record"

/** Says, above a stored test, that it is a record and not the test that is running now. */
export function HistoricalNotice({
  record,
  onBack,
}: {
  record: HistoryRecord
  onBack: () => void
}) {
  return (
    <div
      role="status"
      aria-label="Registro histórico"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-primary-text/30 bg-primary-tint px-4 py-2 text-sm print:hidden"
    >
      <HistoryIcon
        aria-hidden="true"
        strokeWidth={1.75}
        className="size-4 shrink-0 text-primary-text"
      />
      <span className="font-medium">Registro histórico</span>
      <span className="text-muted-foreground tabular-nums">
        {recordLabel(record)} · {formatDateTime(record.recordedAt)}
      </span>
      {record.source === "simulated" && (
        <Badge variant="warning">Simulado</Badge>
      )}
      <Button variant="ghost" size="sm" className="ml-auto" onClick={onBack}>
        <ArrowLeftIcon data-icon="inline-start" strokeWidth={1.75} />
        Voltar ao histórico
      </Button>
    </div>
  )
}
