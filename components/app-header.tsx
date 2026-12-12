"use client"

import { MoonIcon, SunIcon } from "lucide-react"
import { useTheme } from "next-themes"

import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"

export function AppHeader() {
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <header className="border-b border-border print:hidden">
      <div className="mx-auto flex h-14 max-w-page items-center gap-2 px-4 sm:px-6">
        <Logo className="size-5 text-primary-text" />
        <span className="mr-auto text-sm font-semibold tracking-tight">
          AgentTest Labs
        </span>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Alternar tema claro e escuro"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <SunIcon className="hidden dark:block" strokeWidth={1.75} />
          <MoonIcon className="block dark:hidden" strokeWidth={1.75} />
        </Button>
      </div>
    </header>
  )
}
