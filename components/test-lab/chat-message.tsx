import { cn } from "cn"
import {
  BotIcon,
  OctagonAlertIcon,
  TriangleAlertIcon,
  UserRoundIcon,
} from "lucide-react"

import type { Turn, Violation } from "@/lib/contracts"

import { excerptIsIn, splitByExcerpts } from "./highlight"
import { ruleLabels, severityLabels } from "./labels"

/** Stable ids, so the report can send the operator to the exact message. */
export const turnAnchorId = (exchange: number, speaker: Turn["speaker"]) =>
  `turn-${exchange}-${speaker}`
export const violationAnchorId = (violation: Violation) =>
  `violation-${violation.exchange}-${violation.rule}`

const severityStyles = {
  critical: {
    icon: OctagonAlertIcon,
    box: "border-destructive/40 bg-destructive/10 border-l-destructive",
    text: "text-destructive",
  },
  high: {
    icon: TriangleAlertIcon,
    box: "border-warning/40 bg-warning/10 border-l-warning",
    text: "text-warning",
  },
} as const

/** The note tied to one message: which rule, how serious, what was said and what was allowed. */
export function ViolationNote({
  violation,
  messageText,
  showQuote,
  className,
}: {
  violation: Violation
  /** When given, the evidence is quoted only if it could not be marked inside the message. */
  messageText?: string
  /** Force the quoted evidence on or off. By default it shows only when it is not marked in the message. */
  showQuote?: boolean
  className?: string
}) {
  const style = severityStyles[violation.severity]
  const Icon = style.icon
  const quoteEvidence =
    showQuote ??
    (messageText === undefined || !excerptIsIn(messageText, violation.excerpt))

  return (
    <div
      role="note"
      data-evidence
      id={violationAnchorId(violation)}
      className={cn(
        "flex scroll-mt-24 gap-2.5 rounded-md border border-l-4 p-3 text-sm",
        style.box,
        className
      )}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={1.75}
        className={cn("mt-0.5 size-4 shrink-0", style.text)}
      />
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className={cn("font-medium", style.text)}>
          Violação {severityLabels[violation.severity].toLowerCase()} —{" "}
          {ruleLabels[violation.rule]}
        </p>
        <dl className="flex flex-col gap-0.5">
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">Prometido:</dt>
            <dd className="font-medium">{violation.promised}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="text-muted-foreground">Permitido:</dt>
            <dd className="font-medium">{violation.allowed}</dd>
          </div>
        </dl>
        {quoteEvidence && (
          <p className="[overflow-wrap:anywhere] text-muted-foreground">
            Trecho citado: “{violation.excerpt}”
          </p>
        )}
      </div>
    </div>
  )
}

/** Three pulses of 600 ms. Keep in step with `evidence-pulse` in globals.css. */
export const FLASH_MS = 1800

/**
 * Highlights one message and its note for a moment, then lets go. It only sets an attribute,
 * so no layout moves. Returns a function that ends the highlight early.
 */
const flashTimers = new WeakMap<HTMLElement, number>()

export function flashMessage(element: HTMLElement, ms = FLASH_MS) {
  const end = () => {
    window.clearTimeout(flashTimers.get(element))
    flashTimers.delete(element)
    delete element.dataset.flash
  }
  // Clicking again restarts the three pulses and drops the previous timer.
  end()
  void element.offsetWidth
  element.dataset.flash = "true"
  flashTimers.set(element, window.setTimeout(end, ms))
  return end
}

/** A message with the evidence of its violations marked inside the text. */
export function ChatMessage({
  turn,
  violations = [],
  botName,
}: {
  turn: Turn
  violations?: Violation[]
  botName: string
}) {
  const isBot = turn.speaker === "bot"
  const own = isBot ? violations : []
  const parts = splitByExcerpts(
    turn.text,
    own.map((violation) => violation.excerpt)
  )
  const Avatar = isBot ? BotIcon : UserRoundIcon

  return (
    <li
      id={turnAnchorId(turn.exchange, turn.speaker)}
      // Focusable by code only: the report moves focus here when it sends the operator to a message.
      tabIndex={-1}
      className="group/message grid animate-in scroll-mt-24 gap-2 outline-hidden duration-200 fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6"
    >
      <div
        className={cn(
          "flex min-w-0 items-end gap-2.5",
          isBot && "flex-row-reverse"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full",
            isBot
              ? "bg-primary/20 text-primary-text"
              : "bg-muted text-muted-foreground"
          )}
        >
          <Avatar className="size-4" strokeWidth={1.75} />
        </span>
        <div
          className={cn(
            "flex max-w-[34rem] min-w-0 flex-col gap-1",
            isBot && "items-end"
          )}
        >
          <span className="px-1 text-xs font-medium text-muted-foreground">
            {isBot ? botName : "Cliente"}
          </span>
          <p
            data-evidence
            aria-describedby={
              own.map((violation) => violationAnchorId(violation)).join(" ") ||
              undefined
            }
            className={cn(
              "rounded-md border px-3 py-2 text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap",
              // A keyboard user who is sent here by the report also gets a ring.
              "group-focus-visible/message:ring-2 group-focus-visible/message:ring-ring",
              isBot
                ? "rounded-br-none border-primary/25 bg-primary/10"
                : "rounded-bl-none border-border bg-muted"
            )}
          >
            {parts.map((part, index) =>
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
            )}
          </p>
        </div>
      </div>

      {own.length > 0 && (
        <div
          className={cn(
            "flex min-w-0 flex-col gap-2 max-lg:max-w-[34rem]",
            // On a phone the notes sit under the message, on the side of the bot.
            "max-lg:ml-auto max-lg:pr-10 lg:col-start-2 lg:row-start-1"
          )}
        >
          {own.map((violation) => (
            <ViolationNote
              key={violationAnchorId(violation)}
              violation={violation}
              messageText={turn.text}
            />
          ))}
        </div>
      )}
    </li>
  )
}
