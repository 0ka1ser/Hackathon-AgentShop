"use client"

import { MoonIcon, SunIcon } from "lucide-react"
import { useTheme } from "next-themes"

import { Logo } from "@/components/logo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

/**
 * Brand, run status and theme on the first line, the tabs on the second. On a narrow
 * screen the status drops to its own line under the brand instead of squeezing it.
 */
export function AppHeader({
  nav,
  status,
  simulated = false,
}: {
  nav: React.ReactNode
  status: React.ReactNode
  /** The data on screen is sample data, not a real run. */
  simulated?: boolean
}) {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <header className="print:hidden">
      <div className="mx-auto flex min-h-14 max-w-page flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 sm:px-6">
        <div className="order-1 mr-auto flex items-center gap-3">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary-tint text-primary-text">
            <Logo className="size-5" />
          </span>
          <div className="flex flex-col">
            <span className="text-sm leading-5 font-semibold tracking-tight">
              AgentTest Labs
            </span>
            <span className="text-xs leading-4 text-muted-foreground max-sm:hidden">
              Laboratório de testes de agentes
            </span>
          </div>
        </div>
        <div className="order-3 flex w-full items-center gap-3 sm:order-2 sm:w-auto">
          {status}
          {simulated && <Badge variant="warning">Dados simulados</Badge>}
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Alternar tema claro e escuro"
          className="order-2 sm:order-3"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <SunIcon className="hidden dark:block" strokeWidth={1.75} />
          <MoonIcon className="block dark:hidden" strokeWidth={1.75} />
        </Button>
      </div>
      <div className="border-b border-border">
        <div className="mx-auto max-w-page px-4 sm:px-6">{nav}</div>
      </div>
    </header>
  )
}
