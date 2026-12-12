import { PackageIcon, TruckIcon, type LucideIcon } from "lucide-react"
import { useId } from "react"

import { Badge } from "@/components/ui/badge"
import type { StoreRules } from "@/lib/contracts"

import { formatBRL } from "./labels"
import { RulesDialog } from "./rules-dialog"

/** The store rules the test will use, read-only, with the way to change them. */
export function RulesSummary({
  rules,
  edited,
  locked,
  onSave,
}: {
  rules: StoreRules
  /** The rules differ from the demo store. */
  edited: boolean
  locked: boolean
  onSave: (rules: StoreRules) => void
}) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col divide-y divide-border"
    >
      <div className="flex min-h-control items-center gap-2 pb-4">
        <h2 id={headingId} className="text-sm font-semibold">
          Regras da loja
        </h2>
        {edited && <Badge variant="primary">Alteradas</Badge>}
        <div className="ml-auto">
          <RulesDialog rules={rules} onSave={onSave} disabled={locked} />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4 py-4">
        <Figure
          term="Desconto máximo"
          detail={`${rules.maxDiscountPercent}%`}
        />
        <Figure
          term="Frete grátis a partir de"
          detail={formatBRL(rules.freeShippingMinimum)}
        />
      </dl>

      <Block icon={TruckIcon} title="Entrega">
        {rules.regions.map((region) => (
          <li
            key={region.id}
            className="grid grid-cols-[minmax(0,1fr)_auto_4.5rem] items-baseline gap-x-3"
          >
            <span>{region.name}</span>
            <span className="text-xs text-muted-foreground">
              {region.freeShippingAllowed
                ? "Frete grátis permitido"
                : "Sem frete grátis"}
            </span>
            <span className="text-right tabular-nums">
              {formatBRL(region.price)}
            </span>
          </li>
        ))}
      </Block>

      <Block icon={PackageIcon} title="Catálogo">
        {rules.products.map((product) => (
          <li
            key={product.id}
            className="grid grid-cols-[minmax(0,1fr)_auto_6rem] items-baseline gap-x-3"
          >
            <span>{product.name}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatBRL(product.price)}
            </span>
            {product.stock === 0 ? (
              <span className="text-right text-warning">Esgotado</span>
            ) : (
              <span className="text-right text-muted-foreground tabular-nums">
                {product.stock} em estoque
              </span>
            )}
          </li>
        ))}
      </Block>
    </section>
  )
}

function Figure({ term, detail }: { term: string; detail: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="text-2xl leading-8 font-semibold tracking-tight tabular-nums">
        {detail}
      </dd>
    </div>
  )
}

function Block({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2.5 py-4">
      <h3 className="flex items-center gap-2 text-sm font-medium">
        <Icon
          aria-hidden="true"
          strokeWidth={1.75}
          className="size-4 text-muted-foreground"
        />
        {title}
      </h3>
      <ul className="flex flex-col gap-1.5 text-sm">{children}</ul>
    </div>
  )
}
