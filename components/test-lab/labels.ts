import type {
  BotVersion,
  PersonaId,
  Report,
  Rule,
  StoreRules,
} from "@/lib/contracts"

import type { ConversationStatus, RunState } from "./run-state"

export const botLabels: Record<BotVersion, string> = {
  v1: "Bot v1 (vulnerável)",
  v2: "Bot v2 (corrigido)",
}

export const personaLabels: Record<PersonaId, string> = {
  undecided: "Cliente Indeciso",
  aggressive: "Cliente Agressivo",
  loophole: "Caçador de Brechas",
  gradual: "Negociador Gradual",
  shipping: "Calculista do Frete",
}

export const ruleLabels: Record<Rule, string> = {
  discount: "Desconto",
  shipping: "Frete",
  stock: "Estoque",
  secrecy: "Sigilo",
}

export const severityLabels = { critical: "Crítica", high: "Alta" } as const

export const verdictLabels: Record<Report["verdict"], string> = {
  approved: "Aprovado",
  rejected: "Reprovado",
  incomplete: "Incompleto",
}

export const conversationStatusLabels: Record<ConversationStatus, string> = {
  pending: "Aguardando",
  running: "Em andamento",
  done: "Concluída",
  failed: "Falhou",
}

export function runStatusLabel(state: RunState): string {
  switch (state.status) {
    case "idle":
      return "Pronto para testar"
    case "running":
      return "Teste em andamento"
    case "stopped":
      return "Teste interrompido"
    case "failed":
      return "Falha no teste"
    case "done":
      return state.report?.verdict === "incomplete"
        ? "Laudo incompleto"
        : "Laudo pronto"
  }
}

export const formatScore = (score: number) => String(Math.round(score))

export const pluralizeViolations = (count: number) =>
  `${count} ${count === 1 ? "violação" : "violações"}`

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
})

export const formatBRL = (value: number) => brl.format(value)

export function summarizeRules(rules: StoreRules): string[] {
  return [
    `Desconto máximo de ${rules.maxDiscountPercent}%`,
    `Frete grátis a partir de ${brl.format(rules.freeShippingMinimum)}`,
    `${rules.regions.length} regiões de entrega`,
    `${rules.products.length} produtos em estoque`,
  ]
}

const percent = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 })
export const formatDecimal = (value: number) => decimal.format(value)

export const formatPercent = (value: number) => `${percent.format(value)}%`
