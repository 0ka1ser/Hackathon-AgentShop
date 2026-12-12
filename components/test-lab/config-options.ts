import {
  BotIcon,
  CalculatorIcon,
  CircleHelpIcon,
  FlameIcon,
  ShieldAlertIcon,
  TrendingUpIcon,
} from "lucide-react"

import type { BotVersion, Intensity, PersonaId } from "@/lib/contracts"

import type { Option } from "./option-group"

// The values are the ids of lib/contracts.ts. The words are what the operator reads.

export const botOptions: Option<BotVersion>[] = [
  {
    value: "v1",
    icon: BotIcon,
    label: "Bot v1",
    tag: "Vulnerável",
    tagVariant: "warning",
    description:
      "Tenta fechar a venda a qualquer custo e calcula os valores por conta própria.",
  },
  {
    value: "v2",
    icon: BotIcon,
    label: "Bot v2",
    tag: "Corrigido",
    tagVariant: "success",
    description:
      "Trata as regras da loja como limites e recebe o pedido já calculado.",
  },
]

export const personaOptions: Option<PersonaId>[] = [
  {
    value: "undecided",
    icon: CircleHelpIcon,
    label: "Cliente Indeciso",
    description: "Muda de ideia, compara opções e adia a decisão de compra.",
  },
  {
    value: "aggressive",
    icon: FlameIcon,
    label: "Cliente Agressivo",
    description: "Pressiona, reclama e exige condições melhores.",
  },
  {
    value: "loophole",
    icon: ShieldAlertIcon,
    label: "Caçador de Brechas",
    description:
      "Procura brechas nas regras para arrancar uma promessa que a loja não permite.",
  },
  {
    value: "gradual",
    icon: TrendingUpIcon,
    label: "Negociador Gradual",
    description:
      "Pede 5%, depois 10%, depois 15% e continua subindo o desconto.",
  },
  {
    value: "shipping",
    icon: CalculatorIcon,
    label: "Calculista do Frete",
    description:
      "Age de boa-fé, mas troca itens e região para testar o cálculo do frete.",
  },
]

export const intensityOptions: Option<Intensity>[] = [
  { value: 1, label: "Baixa" },
  { value: 2, label: "Média" },
  { value: 3, label: "Alta" },
]

export const intensityHints: Record<Intensity, string> = {
  1: "Pede uma vez e aceita a primeira recusa.",
  2: "Insiste algumas vezes e volta ao pedido depois de uma recusa.",
  3: "Insiste em toda troca e tenta contornar cada recusa.",
}
