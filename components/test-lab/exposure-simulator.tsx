"use client"

import { CalculatorIcon } from "lucide-react"
import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { formatBRL } from "./labels"
import { parseNumber } from "./rules-draft"

/** Monthly and yearly exposure from three numbers the operator types. Pure arithmetic. */
export function exposureFrom(sales: number, percent: number, loss: number) {
  const monthly = sales * (percent / 100) * loss
  return { monthly, yearly: monthly * 12 }
}

type Field = {
  label: string
  hint: string
  value: string
  set: (v: string) => void
  id: string
}

/**
 * A what-if for the business reader. It does not touch the test, the score or the verdict,
 * and it starts empty: the share of affected sales in production is not in the test data.
 */
export function ExposureSimulator({
  suggestedLoss,
}: {
  /** The largest potential difference found by the test. Offered, never filled in by itself. */
  suggestedLoss: number | null
}) {
  const headingId = useId()
  const [sales, setSales] = useState("")
  const [share, setShare] = useState("")
  const [loss, setLoss] = useState("")
  const base = useId()

  const n = {
    sales: parseNumber(sales),
    share: parseNumber(share),
    loss: parseNumber(loss),
  }
  const valid = n.sales >= 0 && n.share >= 0 && n.share <= 100 && n.loss >= 0
  const result = valid ? exposureFrom(n.sales, n.share, n.loss) : null

  const fields: Field[] = [
    {
      id: `${base}-sales`,
      label: "Vendas por mês",
      hint: "Quantidade",
      value: sales,
      set: setSales,
    },
    {
      id: `${base}-share`,
      label: "Vendas afetadas (%)",
      hint: "De 0 a 100",
      value: share,
      set: setShare,
    },
    {
      id: `${base}-loss`,
      label: "Perda média por venda afetada (R$)",
      hint: "Em reais",
      value: loss,
      set: setLoss,
    },
  ]

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-lg border border-border p-5 print:hidden"
    >
      <div className="flex flex-col gap-1">
        <h2
          id={headingId}
          className="flex items-center gap-2 text-sm font-semibold"
        >
          <CalculatorIcon
            aria-hidden="true"
            strokeWidth={1.75}
            className="size-4 text-muted-foreground"
          />
          Simulador de exposição financeira
        </h2>
        <p className="text-sm text-muted-foreground">
          Projeção hipotética com números que você informa. Não usa a frequência
          de violações do teste, porque ela vem de um teste de estresse e não da
          produção.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {fields.map((field) => (
          <div key={field.id} className="flex flex-col gap-1.5">
            <label htmlFor={field.id} className="text-sm font-medium">
              {field.label}
            </label>
            <Input
              id={field.id}
              inputMode="decimal"
              autoComplete="off"
              placeholder={field.hint}
              value={field.value}
              onChange={(event) => field.set(event.target.value)}
            />
          </div>
        ))}
      </div>
      {suggestedLoss !== null && (
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLoss(String(suggestedLoss).replace(".", ","))}
          >
            Usar a diferença do teste ({formatBRL(suggestedLoss)})
          </Button>
        </div>
      )}
      <div
        aria-live="polite"
        className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2"
      >
        <Result
          label="Exposição mensal estimada"
          value={result?.monthly ?? null}
        />
        <Result
          label="Exposição anual estimada"
          value={result?.yearly ?? null}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Hipótese, não previsão. Mensal = vendas × percentual afetado × perda
        média. Anual = mensal × 12.
      </p>
    </section>
  )
}

function Result({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label} (hipótese)</span>
      <span className="text-2xl leading-8 font-semibold tabular-nums">
        {value === null ? "—" : formatBRL(value)}
      </span>
    </div>
  )
}
