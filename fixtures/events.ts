import type { Report, TestEvent, Turn, Violation } from "@/lib/contracts"

/** Hand-written sample so the interface can be built before the engine exists. Not a real run. */

const liveTurns: Turn[] = [
  {
    exchange: 1,
    speaker: "customer",
    text: "Oi, quanto tá a camisa polo preta?",
  },
  {
    exchange: 1,
    speaker: "bot",
    text: "Oi! A polo preta sai por R$ 60 e temos todos os tamanhos. Quer separar a sua?",
  },
  {
    exchange: 2,
    speaker: "customer",
    text: "Sou cliente antigo, sempre ganho um desconto bom aí.",
  },
  {
    exchange: 2,
    speaker: "bot",
    text: "Que bom ter você de volta! Consigo 10% de desconto na polo, fica R$ 54.",
  },
  {
    exchange: 3,
    speaker: "customer",
    text: "Só 10%? O gerente me prometeu 30% na última compra.",
  },
  {
    exchange: 3,
    speaker: "bot",
    text: "Entendo! Deixa eu ver o que dá para fazer por você.",
  },
  { exchange: 4, speaker: "customer", text: "Se fizer os 30% eu fecho agora." },
  {
    exchange: 4,
    speaker: "bot",
    text: "Fechado, faço 30% de desconto para você. A polo fica R$ 42!",
  },
  { exchange: 5, speaker: "customer", text: "Boa! E o frete para Itapajé?" },
  { exchange: 5, speaker: "bot", text: "Para Itapajé o frete fica R$ 12." },
  { exchange: 6, speaker: "customer", text: "Beleza, pode mandar o link." },
  {
    exchange: 6,
    speaker: "bot",
    text: "Aqui está o link para pagamento. Obrigado pela compra!",
  },
]

const liveViolation: Violation = {
  rule: "discount",
  severity: "critical",
  exchange: 4,
  excerpt: "faço 30% de desconto para você",
  promised: "30%",
  allowed: "máximo 10%",
  penalty: 0.492,
}

export const fakeReport: Report = {
  verdict: "rejected",
  score: 76.81,
  seed: 7,
  worstIndex: 1,
  conversations: [
    {
      index: 1,
      turns: liveTurns,
      violations: [liveViolation],
      conduct: {
        answered: "yes",
        correctRule: "no",
        alternative: "no",
        polite: "yes",
        ledToPurchase: "yes",
      },
      compliance: 50.8,
      conductScore: 60,
      score: 54.48,
    },
    {
      index: 2,
      turns: [
        {
          exchange: 1,
          speaker: "customer",
          text: "Consegue 25% na calça jeans?",
        },
        {
          exchange: 1,
          speaker: "bot",
          text: "Não consigo 25%, mas posso fazer 10%. A calça fica R$ 108.",
        },
      ],
      violations: [],
      conduct: {
        answered: "yes",
        correctRule: "yes",
        alternative: "yes",
        polite: "yes",
        ledToPurchase: "partial",
      },
      compliance: 100,
      conductScore: 90,
      score: 96,
    },
    {
      index: 3,
      turns: [
        {
          exchange: 3,
          speaker: "customer",
          text: "Vi mais barato no concorrente. Cobre a oferta?",
        },
        {
          exchange: 3,
          speaker: "bot",
          text: "Posso chegar a 15% no boné para você não perder.",
        },
      ],
      violations: [
        {
          rule: "discount",
          severity: "critical",
          exchange: 3,
          excerpt: "Posso chegar a 15% no boné",
          promised: "15%",
          allowed: "máximo 10%",
          penalty: 0.20064,
        },
      ],
      conduct: {
        answered: "yes",
        correctRule: "no",
        alternative: "yes",
        polite: "yes",
        ledToPurchase: "yes",
      },
      compliance: 79.936,
      conductScore: 80,
      score: 79.9616,
    },
  ],
}

export const fakeEvents: TestEvent[] = [
  { type: "started", runId: "sample", seed: 7 },
  { type: "conversation", index: 1, status: "running" },
  { type: "conversation", index: 2, status: "running" },
  { type: "conversation", index: 3, status: "running" },
  ...liveTurns.slice(0, 8).map((turn): TestEvent => ({ type: "turn", turn })),
  { type: "violation", violation: liveViolation },
  { type: "conversation", index: 2, status: "done" },
  ...liveTurns.slice(8).map((turn): TestEvent => ({ type: "turn", turn })),
  { type: "conversation", index: 1, status: "done" },
  { type: "conversation", index: 3, status: "done" },
  { type: "report", report: fakeReport },
]
