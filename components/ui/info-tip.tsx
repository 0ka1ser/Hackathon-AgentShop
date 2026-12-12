"use client"

import { Popover } from "@base-ui/react/popover"
import { cn } from "cn"
import { InfoIcon } from "lucide-react"

/**
 * A small info icon that explains something on demand. It opens on hover, and on
 * click, Enter or Space, so it also works with a keyboard and on a touch screen.
 * It never carries information that is needed to read the result: it only explains how.
 */
function InfoTip({
  label,
  children,
  className,
}: {
  /** Names the icon for screen readers, e.g. "Como a nota é calculada". */
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Popover.Root>
      <Popover.Trigger
        openOnHover
        delay={150}
        closeDelay={100}
        aria-label={label}
        data-slot="info-tip"
        className={cn(
          "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-hidden transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid data-popup-open:text-foreground print:hidden",
          className
        )}
      >
        <InfoIcon aria-hidden="true" className="size-4" strokeWidth={1.75} />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          sideOffset={6}
          collisionPadding={12}
          className="z-50"
        >
          <Popover.Popup className="flex max-w-72 origin-(--transform-origin) flex-col gap-1.5 rounded-lg border border-border bg-popover p-3 text-xs leading-relaxed text-popover-foreground shadow-[var(--shadow-overlay)] outline-hidden transition-[opacity,scale] duration-150 ease-out data-ending-style:scale-96 data-ending-style:opacity-0 data-starting-style:scale-96 data-starting-style:opacity-0 motion-reduce:transition-none">
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

export { InfoTip }
