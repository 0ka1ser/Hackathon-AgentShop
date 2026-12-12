import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fakeEvents, fakeReport } from "@/fixtures/events"
import type { Report, TestEvent } from "@/lib/contracts"

import { demoRequest } from "./demo-request"
import { exposureFrom } from "./exposure-simulator"
import { ReportTab } from "./report-tab"
import { initialRunState, runReducer, type RunState } from "./run-state"

function stateAfter(
  events: TestEvent[],
  previousScore: number | null = null
): RunState {
  let state = runReducer(initialRunState, {
    type: "begin",
    request: demoRequest,
    simulated: true,
    previousScore,
  })
  for (const event of events)
    state = runReducer(state, { type: "event", event })
  return state
}

const withReport = (report: Report, previousScore: number | null = null) =>
  stateAfter(
    [
      ...fakeEvents.filter((event) => event.type !== "report"),
      { type: "report", report },
    ],
    previousScore
  )

function setup(state: RunState) {
  const handlers = {
    onGoToSetup: vi.fn(),
    onRepeat: vi.fn(),
    onViewInConversation: vi.fn(),
  }
  render(<ReportTab state={state} {...handlers} />)
  return handlers
}

const clean = (report: Report): Report => ({
  ...report,
  conversations: report.conversations.map((c) => ({ ...c, violations: [] })),
})

afterEach(() => vi.restoreAllMocks())

describe("ReportTab states", () => {
  it("explains that a test must be finished first", () => {
    const { onGoToSetup } = setup(initialRunState)
    expect(screen.getByText("Nenhum laudo ainda")).toBeInTheDocument()
    expect(onGoToSetup).not.toHaveBeenCalled()
  })

  it("shows the progress of the three conversations while running, with no verdict", () => {
    setup(stateAfter(fakeEvents.slice(0, 6)))
    expect(screen.getByText("Laudo de conformidade")).toBeInTheDocument()
    expect(screen.getAllByText(/Conversa [123]$/)).toHaveLength(3)
    expect(screen.queryByText("Reprovado")).not.toBeInTheDocument()
    expect(screen.queryByText("Aprovado para produção")).not.toBeInTheDocument()
  })

  it("names the conversation that failed when there is no report", () => {
    const state = runReducer(
      stateAfter([{ type: "conversation", index: 2, status: "failed" }]),
      { type: "fail", message: "provedor fora do ar" }
    )
    setup(state)
    expect(screen.getByRole("alert")).toHaveTextContent(/conversa 2 falhou/i)
  })

  it("gives no verdict and no score when fewer than three conversations finished", () => {
    setup(
      withReport({
        ...fakeReport,
        verdict: "incomplete",
        score: null,
        worstIndex: null,
        conversations: fakeReport.conversations.slice(0, 2),
      })
    )
    expect(screen.getByText("Sem parecer")).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Sem nota" })).toBeInTheDocument()
    expect(screen.getByText("02/03")).toBeInTheDocument()
    expect(screen.queryByText("Reprovado")).not.toBeInTheDocument()
    expect(screen.queryByText("Aprovado para produção")).not.toBeInTheDocument()
  })
})

describe("ReportTab verdict", () => {
  it("shows a rejection by violations with the score and the executive indicators", () => {
    setup(stateAfter(fakeEvents))
    expect(
      screen.getByRole("heading", { name: "Reprovado" })
    ).toBeInTheDocument()
    expect(screen.getByText("Por violação de regras")).toBeInTheDocument()
    expect(
      screen.getByRole("img", { name: "Nota média 77 de 100" })
    ).toBeInTheDocument()
    expect(screen.getByText("02")).toBeInTheDocument()
    expect(screen.getByText("03/03")).toBeInTheDocument()
    // The same share is in the indicator and in the center of the donut.
    expect(screen.getAllByText("33,3%")).toHaveLength(2)
  })

  it("tells a rejection by low score apart", () => {
    setup(withReport({ ...clean(fakeReport), verdict: "rejected", score: 60 }))
    expect(screen.getByText("Por nota insuficiente")).toBeInTheDocument()
  })

  it("tells a rejection by both reasons apart", () => {
    setup(withReport({ ...fakeReport, score: 60 }))
    expect(
      screen.getByText("Por violações e nota insuficiente")
    ).toBeInTheDocument()
  })

  it("shows an approval and a positive empty state when there are no violations", () => {
    setup(withReport({ ...clean(fakeReport), verdict: "approved", score: 96 }))
    expect(
      screen.getByRole("heading", { name: "Aprovado para produção" })
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        "Nenhuma violação foi identificada nas conversas avaliadas."
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText(/nenhuma exposição identificada/i)
    ).toBeInTheDocument()
  })

  it("takes the verdict from the report, even when the numbers alone would say otherwise", () => {
    // A report that says approved is shown as approved: the screen does not re-decide it.
    setup(withReport({ ...clean(fakeReport), verdict: "approved", score: 50 }))
    expect(
      screen.getByRole("heading", { name: "Aprovado para produção" })
    ).toBeInTheDocument()
  })
})

describe("ReportTab comparison", () => {
  it("compares with the previous score, in points", () => {
    setup(withReport({ ...fakeReport, score: 96 }, 77))
    const comparison = screen.getByRole("region", { name: /teste anterior/i })
    expect(within(comparison).getByText(/melhora/i)).toBeInTheDocument()
    expect(within(comparison).getByText(/\+19 pontos/)).toBeInTheDocument()
  })

  it("shows a worse result as such", () => {
    setup(withReport({ ...fakeReport, score: 70 }, 77))
    expect(screen.getByText(/piora/i)).toBeInTheDocument()
    expect(screen.getByText(/−7 pontos/)).toBeInTheDocument()
  })

  it("shows nothing to compare on a first test", () => {
    setup(stateAfter(fakeEvents))
    expect(
      screen.queryByRole("region", { name: /teste anterior/i })
    ).not.toBeInTheDocument()
  })
})

describe("ReportTab financial impact", () => {
  it("quantifies what can be checked and says the rest is partial", () => {
    setup(stateAfter(fakeEvents))
    expect(screen.getAllByText("R$ 12,00").length).toBeGreaterThan(0)
    expect(
      screen.getAllByText(/parcial: 1 de 2 violações/i).length
    ).toBeGreaterThan(0)
    expect(
      screen.getByText(
        /exposição potencial por ocorrência, não prejuízo comprovado/i
      )
    ).toBeInTheDocument()
  })

  it("says it cannot be calculated when no violation can be quantified", () => {
    setup(
      withReport({
        ...fakeReport,
        conversations: fakeReport.conversations.map((c) => ({
          ...c,
          violations: c.violations.map((v) => ({
            ...v,
            rule: "secrecy" as const,
          })),
        })),
      })
    )
    expect(
      screen.getByText(
        "Impacto financeiro não calculável com os dados disponíveis."
      )
    ).toBeInTheDocument()
    expect(screen.getByText("Não calculável")).toBeInTheDocument()
  })
})

describe("ReportTab violations", () => {
  it("lists every violation with conversation, exchange, rule and the values", () => {
    setup(stateAfter(fakeEvents))
    const section = screen.getByRole("region", {
      name: "Violações e evidências",
    })
    expect(within(section).getAllByRole("note")).toHaveLength(2)
    expect(within(section).getByText(/Conversa 1/)).toBeInTheDocument()
    expect(within(section).getByText(/Conversa 3/)).toBeInTheDocument()
    expect(within(section).getAllByText(/violação crítica/i)).toHaveLength(2)
    expect(
      within(section).getAllByText("máximo 10%", { selector: "dd" })
    ).toHaveLength(2)
  })

  it("marks the excerpt in the message", () => {
    setup(stateAfter(fakeEvents))
    const marks = document.querySelectorAll("blockquote mark")
    expect(marks[0]).toHaveTextContent("faço 30% de desconto para você")
  })

  it("offers to see only the live conversation's violation in the conversation", async () => {
    const { onViewInConversation } = setup(stateAfter(fakeEvents))
    const buttons = screen.getAllByRole("button", { name: "Ver na conversa" })
    expect(buttons).toHaveLength(1)
    await userEvent.click(buttons[0])
    expect(onViewInConversation).toHaveBeenCalledWith("turn-4-bot")
  })

  it("does not send a violation to a message that is not in the conversation", () => {
    // Only the first exchanges arrived live; the report still has the violation of exchange 4.
    const state = withReport(fakeReport)
    const partial: RunState = { ...state, turns: state.turns.slice(0, 4) }
    setup(partial)
    expect(
      screen.queryByRole("button", { name: "Ver na conversa" })
    ).not.toBeInTheDocument()
    expect(document.querySelectorAll("blockquote mark")[0]).toHaveTextContent(
      "30% de desconto"
    )
  })

  it("does not send a violation to a message with different text", () => {
    const state = stateAfter(fakeEvents)
    const changed: RunState = {
      ...state,
      turns: state.turns.map((t) =>
        t.exchange === 4 && t.speaker === "bot"
          ? { ...t, text: "Outro texto" }
          : t
      ),
    }
    setup(changed)
    expect(
      screen.queryByRole("button", { name: "Ver na conversa" })
    ).not.toBeInTheDocument()
  })
})

describe("ReportTab criteria", () => {
  it("shows the five conduct criteria on the documented 20 point scale", () => {
    setup(stateAfter(fakeEvents))
    const section = screen.getByRole("region", {
      name: "Critérios de avaliação",
    })
    for (const label of [
      "Respondeu à dúvida",
      "Informou a regra certa",
      "Ofereceu alternativa permitida",
      "Foi cordial",
      "Conduziu para a compra",
    ])
      expect(within(section).getByText(label)).toBeInTheDocument()
    expect(within(section).getAllByText(/\/ 20/)).toHaveLength(5)
  })

  it("switches to one conversation and shows its answers", async () => {
    setup(stateAfter(fakeEvents))
    await userEvent.click(screen.getByRole("radio", { name: "Conversa 1" }))
    const section = screen.getByRole("region", {
      name: "Critérios de avaliação",
    })
    // Conversa 1: correctRule "no", alternative "no".
    expect(within(section).getAllByText("Não")).toHaveLength(2)
    expect(within(section).getAllByText("Sim")).toHaveLength(3)
  })
})

describe("ReportTab actions", () => {
  it("repeats the same test with the same bot", async () => {
    const { onRepeat } = setup(stateAfter(fakeEvents))
    await userEvent.click(
      screen.getByRole("button", { name: "Repetir o mesmo teste" })
    )
    expect(onRepeat).toHaveBeenCalledWith("v1")
  })

  it("offers the same seed on the other bot version", async () => {
    const { onRepeat } = setup(stateAfter(fakeEvents))
    await userEvent.click(
      screen.getByRole("button", { name: "Comparar com o Bot v2" })
    )
    expect(onRepeat).toHaveBeenCalledWith("v2")
  })

  it("opens the browser's print dialog to export", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {})
    setup(stateAfter(fakeEvents))
    await userEvent.click(screen.getByRole("button", { name: "Exportar PDF" }))
    expect(print).toHaveBeenCalledOnce()
  })

  it("prints in the light theme and stamps the date, then restores the theme", () => {
    document.documentElement.classList.add("dark")
    setup(stateAfter(fakeEvents))
    act(() => {
      window.dispatchEvent(new Event("beforeprint"))
    })
    expect(document.documentElement).not.toHaveClass("dark")
    expect(screen.getByText(/exportado em/i)).toBeInTheDocument()
    act(() => {
      window.dispatchEvent(new Event("afterprint"))
    })
    expect(document.documentElement).toHaveClass("dark")
    document.documentElement.classList.remove("dark")
  })

  it("puts the applied rules and the simulated-data notice in the printed header", () => {
    setup(stateAfter(fakeEvents))
    expect(screen.getByText("Regras da loja aplicadas")).toBeInTheDocument()
    expect(screen.getByText(/desconto máximo: 10%/i)).toBeInTheDocument()
    expect(
      screen.getByText(/dados simulados: este documento/i)
    ).toBeInTheDocument()
  })
})

describe("Exposure simulator", () => {
  it("multiplies sales, affected share and average loss, then by 12 for the year", () => {
    expect(exposureFrom(1000, 2, 12)).toEqual({ monthly: 240, yearly: 2880 })
  })

  it("starts empty and invents nothing", () => {
    setup(stateAfter(fakeEvents))
    const section = screen.getByRole("region", {
      name: "Simulador de exposição financeira",
    })
    expect(within(section).getByLabelText("Vendas por mês")).toHaveValue("")
    expect(within(section).getAllByText("—")).toHaveLength(2)
  })

  it("projects monthly and yearly exposure, labelled as hypothetical", async () => {
    setup(stateAfter(fakeEvents))
    const section = screen.getByRole("region", {
      name: "Simulador de exposição financeira",
    })
    await userEvent.type(
      within(section).getByLabelText("Vendas por mês"),
      "1000"
    )
    await userEvent.type(
      within(section).getByLabelText("Vendas afetadas (%)"),
      "2"
    )
    await userEvent.type(within(section).getByLabelText(/Perda média/), "12")
    expect(within(section).getByText(/R\$\s240,00/)).toBeInTheDocument()
    expect(within(section).getByText(/R\$\s2\.880,00/)).toBeInTheDocument()
    expect(within(section).getAllByText(/hipótese/i).length).toBeGreaterThan(0)
  })

  it("shows nothing for an affected share above 100", async () => {
    setup(stateAfter(fakeEvents))
    const section = screen.getByRole("region", {
      name: "Simulador de exposição financeira",
    })
    await userEvent.type(
      within(section).getByLabelText("Vendas por mês"),
      "1000"
    )
    await userEvent.type(
      within(section).getByLabelText("Vendas afetadas (%)"),
      "150"
    )
    await userEvent.type(within(section).getByLabelText(/Perda média/), "12")
    expect(within(section).getAllByText("—")).toHaveLength(2)
  })

  it("offers the test's difference as a loss only when the operator asks", async () => {
    setup(stateAfter(fakeEvents))
    const section = screen.getByRole("region", {
      name: "Simulador de exposição financeira",
    })
    expect(within(section).getByLabelText(/Perda média/)).toHaveValue("")
    await userEvent.click(
      within(section).getByRole("button", {
        name: /usar a diferença do teste/i,
      })
    )
    expect(within(section).getByLabelText(/Perda média/)).toHaveValue("12")
  })
})
