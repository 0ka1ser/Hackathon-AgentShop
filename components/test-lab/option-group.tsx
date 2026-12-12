"use client"

import { Radio } from "@base-ui/react/radio"
import { RadioGroup } from "@base-ui/react/radio-group"
import { cn } from "cn"
import { CheckIcon, type LucideIcon } from "lucide-react"
import { useId } from "react"

import { Badge } from "@/components/ui/badge"

export type Option<V extends string | number> = {
  value: V
  label: string
  /** A short status written next to the label, like "Vulnerável". */
  tag?: string
  tagVariant?: "warning" | "success"
  description?: string
  icon?: LucideIcon
}

type Layout = "tiles" | "rows" | "segmented"

const containerClasses: Record<Layout, string> = {
  tiles: "grid gap-3 sm:grid-cols-2",
  rows: "flex flex-col gap-2",
  segmented:
    "flex h-control w-full items-center rounded-full bg-muted p-0.5 sm:max-w-xs",
}

// Tiles and rows share one look: an outline that turns green, with a tinted fill, when selected.
const card =
  "flex items-start gap-3 rounded-md border border-border bg-card not-has-data-disabled:hover:border-border-strong not-has-data-disabled:hover:bg-accent/50 has-data-checked:border-primary-text has-data-checked:bg-primary-tint has-data-checked:hover:bg-primary-tint"

const itemClasses: Record<Layout, string> = {
  tiles: cn(card, "p-3.5"),
  rows: cn(card, "px-3 py-2.5"),
  segmented:
    "flex h-7 flex-1 items-center justify-center rounded-full px-4 text-sm font-medium text-muted-foreground not-has-data-disabled:hover:text-foreground has-data-checked:bg-primary has-data-checked:text-primary-foreground has-data-checked:hover:text-primary-foreground",
}

function Item<V extends string | number>({
  option,
  layout,
}: {
  option: Option<V>
  layout: Layout
}) {
  const id = useId()
  const labelId = `${id}-label`
  const descriptionId = `${id}-description`
  const Icon = option.icon

  return (
    <label
      className={cn(
        "group/option relative cursor-pointer transition-colors duration-[120ms] ease-out select-none has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-focus-visible:outline-solid has-data-disabled:pointer-events-none has-data-disabled:text-subtle-foreground has-data-disabled:[&_[data-description]]:text-subtle-foreground",
        itemClasses[layout]
      )}
    >
      {Icon && (
        <Icon
          aria-hidden="true"
          strokeWidth={1.75}
          className="mt-0.5 size-5 shrink-0 text-muted-foreground transition-colors duration-[120ms] group-has-data-checked/option:text-primary-text"
        />
      )}
      <span
        className={cn(
          "flex min-w-0 flex-1 flex-col gap-0.5",
          layout === "segmented" && "flex-none"
        )}
      >
        <span
          id={labelId}
          className={cn(
            "flex items-center gap-2",
            layout !== "segmented" && "text-sm font-medium"
          )}
        >
          {option.label}
          {option.tag && (
            <Badge variant={option.tagVariant}>{option.tag}</Badge>
          )}
        </span>
        {option.description && (
          <span
            id={descriptionId}
            data-description=""
            className="text-sm text-muted-foreground"
          >
            {option.description}
          </span>
        )}
      </span>
      <Radio.Root
        value={option.value}
        aria-labelledby={labelId}
        aria-describedby={option.description ? descriptionId : undefined}
        className={
          layout === "segmented"
            ? "sr-only"
            : "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-border-strong text-primary-foreground outline-hidden transition-colors duration-[120ms] ease-out data-checked:border-primary data-checked:bg-primary"
        }
      >
        <Radio.Indicator className="flex data-unchecked:hidden">
          <CheckIcon className="size-3" strokeWidth={2.25} />
        </Radio.Indicator>
      </Radio.Root>
    </label>
  )
}

/** A single choice among a few options. The heading that names it lives outside, and `labelledBy` points to it. */
export function OptionGroup<V extends string | number>({
  labelledBy,
  options,
  value,
  onValueChange,
  layout,
  disabled = false,
  className,
}: {
  labelledBy: string
  options: Option<V>[]
  value: V
  onValueChange: (value: V) => void
  layout: Layout
  disabled?: boolean
  className?: string
}) {
  return (
    <RadioGroup
      aria-labelledby={labelledBy}
      value={value}
      onValueChange={(next) => onValueChange(next as V)}
      disabled={disabled}
      className={cn(containerClasses[layout], className)}
    >
      {options.map((option) => (
        <Item key={option.value} option={option} layout={layout} />
      ))}
    </RadioGroup>
  )
}
