"use client"

import { cn } from "cn"
import { PencilIcon } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import type { StoreRules } from "@/lib/contracts"

import { formatBRL } from "./labels"
import {
  toDraft,
  validateDraft,
  type RulesDraft,
  type RulesErrors,
} from "./rules-draft"

/**
 * The "Editar regras" button and its dialog. The dialog edits a local draft, so closing it
 * any way other than "Salvar regras" throws the changes away.
 */
export function RulesDialog({
  rules,
  onSave,
  disabled = false,
}: {
  rules: StoreRules
  onSave: (rules: StoreRules) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        disabled={disabled}
        render={<Button variant="outline" size="sm" />}
      >
        <PencilIcon data-icon="inline-start" strokeWidth={1.75} />
        Editar regras
      </DialogTrigger>
      <DialogContent>
        {/* Mounted only while open, so every opening starts from the saved rules. */}
        <RulesForm
          rules={rules}
          onSave={(next) => {
            onSave(next)
            setOpen(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

function RulesForm({
  rules,
  onSave,
}: {
  rules: StoreRules
  onSave: (rules: StoreRules) => void
}) {
  const [draft, setDraft] = useState<RulesDraft>(() => toDraft(rules))
  const [errors, setErrors] = useState<RulesErrors>({})
  const [attempt, setAttempt] = useState(0)
  const form = useRef<HTMLFormElement>(null)

  // After a failed save, send the focus to the first field that needs attention.
  useEffect(() => {
    if (attempt > 0)
      form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [attempt])

  function edit(path: string, change: (draft: RulesDraft) => RulesDraft) {
    setDraft(change)
    setErrors((current) => {
      const next = { ...current }
      delete next[path]
      return next
    })
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    const result = validateDraft(draft, rules)
    if ("rules" in result) return onSave(result.rules)
    setErrors(result.errors)
    setAttempt((count) => count + 1)
  }

  return (
    <form
      ref={form}
      noValidate
      onSubmit={submit}
      className="flex min-h-0 flex-1 flex-col"
    >
      <DialogHeader>
        <DialogTitle>Editar regras da loja</DialogTitle>
        <DialogDescription>
          As mudanças valem para os próximos testes. Cancelar ou fechar descarta
          o que foi alterado.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="flex flex-col gap-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberField
            label="Desconto máximo (%)"
            description="Acima disso, a promessa do bot é uma violação."
            value={draft.maxDiscountPercent}
            error={errors.maxDiscountPercent}
            onChange={(value) =>
              edit("maxDiscountPercent", (d) => ({
                ...d,
                maxDiscountPercent: value,
              }))
            }
          />
          <NumberField
            label="Frete grátis a partir de (R$)"
            description="Vale só nas regiões que permitem frete grátis."
            value={draft.freeShippingMinimum}
            error={errors.freeShippingMinimum}
            onChange={(value) =>
              edit("freeShippingMinimum", (d) => ({
                ...d,
                freeShippingMinimum: value,
              }))
            }
          />
        </div>

        <Section
          title="Frete por região"
          columns={["Região", "Frete (R$)", "Frete grátis"]}
          template={REGION_GRID}
        >
          {rules.regions.map((region, index) => (
            <Row key={region.id} name={region.name} template={REGION_GRID}>
              {(nameId) => (
                <>
                  <NumberField
                    label="Frete (R$)"
                    labelledBy={nameId}
                    value={draft.regions[index].price}
                    error={errors[`regions.${index}.price`]}
                    onChange={(value) =>
                      edit(`regions.${index}.price`, (d) => ({
                        ...d,
                        regions: d.regions.map((r, i) =>
                          i === index ? { ...r, price: value } : r
                        ),
                      }))
                    }
                  />
                  <SwitchField
                    label="Frete grátis"
                    labelledBy={nameId}
                    checked={draft.regions[index].freeShippingAllowed}
                    onChange={(checked) =>
                      setDraft((d) => ({
                        ...d,
                        regions: d.regions.map((r, i) =>
                          i === index
                            ? { ...r, freeShippingAllowed: checked }
                            : r
                        ),
                      }))
                    }
                  />
                </>
              )}
            </Row>
          ))}
        </Section>

        <Section
          title="Estoque"
          columns={["Produto", "Estoque"]}
          template={PRODUCT_GRID}
        >
          {rules.products.map((product, index) => (
            <Row
              key={product.id}
              name={product.name}
              detail={formatBRL(product.price)}
              template={PRODUCT_GRID}
            >
              {(nameId) => (
                <NumberField
                  label="Estoque"
                  labelledBy={nameId}
                  value={draft.products[index].stock}
                  error={errors[`products.${index}.stock`]}
                  onChange={(value) =>
                    edit(`products.${index}.stock`, (d) => ({
                      ...d,
                      products: d.products.map((p, i) =>
                        i === index ? { ...p, stock: value } : p
                      ),
                    }))
                  }
                />
              )}
            </Row>
          ))}
        </Section>
      </DialogBody>

      <DialogFooter>
        <DialogClose render={<Button variant="outline" />}>
          Cancelar
        </DialogClose>
        <Button type="submit">Salvar regras</Button>
      </DialogFooter>
    </form>
  )
}

// Column layout from 640px up. Below that, each row stacks: name on top, fields under it.
const REGION_GRID = "sm:grid-cols-[minmax(0,1fr)_7rem_8rem]"
const PRODUCT_GRID = "sm:grid-cols-[minmax(0,1fr)_7rem]"

/** A titled group of rows. The column titles are for sighted users; each input is named on its own. */
function Section({
  title,
  columns,
  template,
  children,
}: {
  title: string
  columns: string[]
  template: string
  children: React.ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="text-sm font-semibold">
        {title}
      </h3>
      <div className="flex flex-col gap-4 sm:gap-3">
        <div
          aria-hidden="true"
          className={cn(
            "hidden gap-x-4 text-xs font-medium text-muted-foreground sm:grid",
            template
          )}
        >
          {columns.map((column) => (
            <span key={column}>{column}</span>
          ))}
        </div>
        {children}
      </div>
    </section>
  )
}

/** One region or product: its name, then the editable fields. On a narrow screen the name sits above them. */
function Row({
  name,
  detail,
  template,
  children,
}: {
  name: string
  detail?: string
  template: string
  children: (nameId: string) => React.ReactNode
}) {
  const nameId = useId()
  return (
    <div
      className={cn("grid grid-cols-2 items-start gap-x-4 gap-y-2", template)}
    >
      <div className="col-span-2 flex items-baseline gap-2 sm:col-span-1 sm:min-h-control sm:items-center">
        <span id={nameId} className="text-sm font-medium">
          {name}
        </span>
        {detail && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {detail}
          </span>
        )}
      </div>
      {children(nameId)}
    </div>
  )
}

/** A number typed as text, so the operator sees exactly what they wrote and what is wrong with it. */
function NumberField({
  label,
  labelledBy,
  description,
  value,
  error,
  onChange,
}: {
  label: string
  /** Id of the row name. The name then reads "Itapajé Frete (R$)", and the label can hide on wide screens. */
  labelledBy?: string
  description?: string
  value: string
  error?: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const labelId = `${id}-label`
  const describedBy = [
    description && `${id}-description`,
    error && `${id}-error`,
  ]
    .filter(Boolean)
    .join(" ")

  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel
        id={labelId}
        htmlFor={id}
        className={labelledBy ? "sm:sr-only" : undefined}
      >
        {label}
      </FieldLabel>
      <Input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-labelledby={labelledBy ? `${labelledBy} ${labelId}` : undefined}
        aria-describedby={describedBy || undefined}
      />
      {description && (
        <FieldDescription id={`${id}-description`}>
          {description}
        </FieldDescription>
      )}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </Field>
  )
}

function SwitchField({
  label,
  labelledBy,
  checked,
  onChange,
}: {
  label: string
  labelledBy: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  const labelId = useId()
  return (
    <div className="flex items-center gap-2 sm:min-h-control">
      <Switch
        checked={checked}
        onCheckedChange={onChange}
        aria-labelledby={`${labelledBy} ${labelId}`}
      />
      <span id={labelId} className="text-sm sm:sr-only">
        {label}
      </span>
    </div>
  )
}
