import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fakeEvents, fakeReport } from "@/fixtures/events"
import type { TestRequest } from "@/lib/contracts"

import { demoRequest } from "./demo-request"
import { createSampleSource, type TestEventSource } from "./event-source"
import {
  createLocalHistoryStore,
  createMemoryHistoryStore,
  type HistoryStore,
} from "./history-store"
import { approvedReport, makeRecord } from "./history-test-utils"
import { TestLab } from "./test-lab"

const instant = createSampleSource({ delayMs: 0 })
const tab = (name: RegExp) => screen.getByRole("tab", { name })

afterEach(() => vi.restoreAllMocks())

async function finishTest() {
  await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
  await screen.findByRole("button", { name: "Ver laudo" })
}

async function openHistory() {
  await userEvent.click(tab(/histórico/i))
}

async function rowAction(label: string, action: string) {
  await userEvent.click(
    screen.getByRole("button", { name: `Ações de ${label}` })
  )
  await userEvent.click(await screen.findByRole("menuitem", { name: action }))
}

/** Emits the first exchanges and then waits forever, like a test that is still running. */
const hanging: TestEventSource = {
  simulated: true,
  async *run() {
    for (const event of fakeEvents.slice(0, 8)) yield event
    await new Promise(() => {})
  },
}

describe("history tab", () => {
  it("is the fourth tab, next to Laudo", () => {
    render(<TestLab source={instant} history={createMemoryHistoryStore()} />)
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual([
      "Configurar",
      "Conversa",
      "Laudo",
      "Histórico",
    ])
  })

  it("starts empty, says what will appear and leads to a new test", async () => {
    render(<TestLab source={instant} history={createMemoryHistoryStore()} />)
    await openHistory()
    expect(await screen.findByText("Nenhum teste ainda")).toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
    await userEvent.click(
      screen.getAllByRole("button", { name: "Novo teste" })[0]
    )
    expect(tab(/configurar/i)).toHaveAttribute("aria-selected", "true")
  })

  it("shows a loading state until the stored records are read", async () => {
    const slow: HistoryStore = {
      location: "browser",
      load: () => new Promise(() => {}),
      save: async () => ({ ok: true }),
    }
    render(<TestLab source={instant} history={slow} />)
    await openHistory()
    expect(screen.getByLabelText("Carregando o histórico")).toHaveAttribute(
      "aria-busy",
      "true"
    )
  })

  it("records a finished test, marked as simulated and saved in this browser", async () => {
    render(<TestLab source={instant} history={createLocalHistoryStore()} />)
    await finishTest()
    await openHistory()
    const table = await screen.findByRole("table")
    const row = within(table).getByText("Teste #001").closest("tr")!
    expect(within(row).getByText("Reprovado")).toBeInTheDocument()
    expect(within(row).getByText("Simulado")).toBeInTheDocument()
    expect(screen.getByText(/salvos neste navegador/i)).toBeInTheDocument()
    expect(
      screen.getByText("Testes realizados").closest("div")
    ).toHaveTextContent("1")
  })

  it("gets the test back after the page is reloaded", async () => {
    const first = render(
      <TestLab source={instant} history={createLocalHistoryStore()} />
    )
    await finishTest()
    first.unmount()
    // A new page: new components and a new store object. Only localStorage is shared.
    render(<TestLab source={instant} history={createLocalHistoryStore()} />)
    await openHistory()
    expect(await screen.findByText("Teste #001")).toBeInTheDocument()
  })

  it("records each execution once, with its own number", async () => {
    render(<TestLab source={instant} history={createLocalHistoryStore()} />)
    await finishTest()
    await userEvent.click(tab(/laudo/i))
    await userEvent.click(
      screen.getByRole("button", { name: "Repetir o mesmo teste" })
    )
    await screen.findByRole("button", { name: "Ver laudo" })
    await openHistory()
    const table = await screen.findByRole("table")
    expect(within(table).getByText("Teste #001")).toBeInTheDocument()
    expect(within(table).getByText("Teste #002")).toBeInTheDocument()
    expect(within(table).getAllByRole("row")).toHaveLength(3) // header + 2
    expect(
      JSON.parse(localStorage.getItem("agenttest-labs:history:v1")!)
    ).toHaveLength(2)
  })

  it("records an interrupted test as interrupted, not as a verdict", async () => {
    render(<TestLab source={hanging} history={createMemoryHistoryStore()} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await userEvent.click(
      await screen.findByRole("button", { name: "Interromper teste" })
    )
    await openHistory()
    const row = (await screen.findByText("Teste #001")).closest("tr")!
    expect(within(row).getByText("Interrompido")).toBeInTheDocument()
    expect(
      screen.getByText("Taxa de aprovação").closest("div")
    ).toHaveTextContent("—")
  })

  it("warns when the browser cannot save, and keeps the test in the list", async () => {
    const full: HistoryStore = {
      location: "browser",
      load: async () => ({ records: [], skipped: 0, error: null }),
      save: async () => ({ ok: false, reason: "quota" }),
    }
    render(<TestLab source={instant} history={full} />)
    await finishTest()
    await openHistory()
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /armazenamento do navegador está cheio/i
    )
    expect(screen.getByText("Teste #001")).toBeInTheDocument()
  })

  it("says when stored records were invalid and left out", async () => {
    const damaged: HistoryStore = {
      location: "browser",
      load: async () => ({ records: [makeRecord()], skipped: 2, error: null }),
      save: async () => ({ ok: true }),
    }
    render(<TestLab source={instant} history={damaged} />)
    await openHistory()
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "2 registros inválidos foram ignorados"
    )
  })
})

describe("history list", () => {
  const seeded = () =>
    createMemoryHistoryStore([
      makeRecord({
        id: "a",
        number: 1,
        recordedAt: "2026-12-12T10:00:00.000Z",
        report: { ...approvedReport },
      }),
      makeRecord({
        id: "b",
        number: 2,
        recordedAt: "2026-12-12T11:00:00.000Z",
      }),
      makeRecord({
        id: "c",
        number: 3,
        recordedAt: "2026-12-12T12:00:00.000Z",
        request: { ...demoRequest, botVersion: "v2", personaId: "shipping" },
        report: { ...approvedReport },
      }),
    ])

  it("lists the newest first and counts only concluded tests in the rates", async () => {
    render(<TestLab source={instant} history={seeded()} />)
    await openHistory()
    const rows = within(await screen.findByRole("table"))
      .getAllByRole("row")
      .slice(1)
    expect(
      rows.map((r) => within(r).getAllByRole("button")[0].textContent)
    ).toEqual(["Teste #003", "Teste #002", "Teste #001"])
    expect(
      screen.getByText("Taxa de aprovação").closest("div")
    ).toHaveTextContent("66,7%")
  })

  it("searches and filters together, then clears", async () => {
    render(<TestLab source={instant} history={seeded()} />)
    await openHistory()
    await screen.findByRole("table")
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Buscar testes" }),
      "brechas"
    )
    expect(screen.queryByText("Teste #003")).not.toBeInTheDocument()
    expect(screen.getByText("Teste #002")).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole("combobox", { name: "Filtrar por parecer" })
    )
    await userEvent.click(
      await screen.findByRole("option", { name: "Aprovado" })
    )
    expect(screen.queryByText("Teste #002")).not.toBeInTheDocument()
    expect(screen.getByText("Teste #001")).toBeInTheDocument()

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Buscar testes" }),
      "zzz"
    )
    expect(
      await screen.findByText("Nenhum teste encontrado")
    ).toBeInTheDocument()
    await userEvent.click(
      screen.getAllByRole("button", { name: "Limpar filtros" })[0]
    )
    expect(screen.getByText("Teste #003")).toBeInTheDocument()
    expect(screen.getByText("Teste #001")).toBeInTheDocument()
  })

  it("pages the list", async () => {
    const many = createMemoryHistoryStore(
      Array.from({ length: 10 }, (_, i) =>
        makeRecord({
          id: `r${i}`,
          number: i + 1,
          recordedAt: `2026-12-12T1${i}:00:00.000Z`.replace(
            "T1",
            i < 10 ? "T0" : "T1"
          ),
        })
      )
    )
    render(<TestLab source={instant} history={many} />)
    await openHistory()
    await screen.findByRole("table")
    expect(screen.getByText("Mostrando 8 de 10 testes")).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Próxima página" })
    )
    expect(screen.getByText("Mostrando 2 de 10 testes")).toBeInTheDocument()
  })

  it("offers each record only what its stored data supports", async () => {
    const store = createMemoryHistoryStore([
      makeRecord({ id: "s", number: 1, status: "stopped", report: null }),
      makeRecord({
        id: "f",
        number: 2,
        status: "failed",
        report: null,
        turns: [],
        violations: [],
        error: "x",
      }),
      makeRecord({
        id: "i",
        number: 3,
        report: {
          ...fakeReport,
          verdict: "incomplete",
          score: null,
          worstIndex: null,
        },
      }),
    ])
    render(<TestLab source={instant} history={store} />)
    await openHistory()
    await screen.findByRole("table")
    const items = async (label: string) => {
      await userEvent.click(
        screen.getByRole("button", { name: `Ações de ${label}` })
      )
      const names = (await screen.findAllByRole("menuitem")).map(
        (i) => i.textContent
      )
      await userEvent.keyboard("{Escape}")
      return names
    }
    expect(await items("Teste #001")).toEqual(["Ver conversa", "Repetir teste"])
    expect(await items("Teste #002")).toEqual(["Repetir teste"])
    // An incomplete report can be read, but is not exported as a final document.
    expect(await items("Teste #003")).toEqual([
      "Ver conversa",
      "Ver laudo",
      "Repetir teste",
    ])
  })

  it("uses a compact list on a phone", async () => {
    window.matchMedia = ((query: string) => ({
      matches: query.includes("max-width"),
      addEventListener() {},
      removeEventListener() {},
    })) as unknown as typeof window.matchMedia
    render(<TestLab source={instant} history={seeded()} />)
    await openHistory()
    await screen.findByText("Teste #003")
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(3)
    // @ts-expect-error restore the jsdom default of having no matchMedia
    delete window.matchMedia
  })
})

describe("reading a stored test", () => {
  const store = () =>
    createMemoryHistoryStore([
      makeRecord({
        id: "old",
        number: 1,
        request: {
          ...demoRequest,
          rules: { ...demoRequest.rules, maxDiscountPercent: 25 },
        },
      }),
    ])

  it("opens its conversation as a read-only record, with a way back", async () => {
    render(<TestLab source={instant} history={store()} />)
    await openHistory()
    await screen.findByRole("table")
    await rowAction("Teste #001", "Ver conversa")
    expect(
      screen.getByRole("status", { name: "Registro histórico" })
    ).toHaveTextContent("Registro histórico")
    // The violation stays marked inside the stored message.
    expect(
      document.getElementById("turn-4-bot")?.querySelector("mark")
    ).toHaveTextContent("faço 30% de desconto para você")
    expect(
      screen.queryByRole("button", { name: /interromper|tentar de novo/i })
    ).not.toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Voltar ao histórico" })
    )
    expect(
      screen.getByRole("heading", { name: "Histórico de testes" })
    ).toBeInTheDocument()
  })

  it("opens its report with the rules that test used, not the current ones", async () => {
    render(<TestLab source={instant} history={store()} />)
    await openHistory()
    await screen.findByRole("table")
    await rowAction("Teste #001", "Ver laudo")
    expect(
      screen.getByRole("status", { name: "Registro histórico" })
    ).toHaveTextContent("Registro histórico")
    expect(screen.getByText(/desconto máximo: 25%/i)).toBeInTheDocument()
    expect(screen.queryByText(/desconto máximo: 10%/i)).not.toBeInTheDocument()
  })

  it("leads from the stored report to the evidence in that stored conversation", async () => {
    render(<TestLab source={instant} history={store()} />)
    await openHistory()
    await screen.findByRole("table")
    await rowAction("Teste #001", "Ver laudo")
    await userEvent.click(
      screen.getByRole("button", { name: "Ver na conversa" })
    )
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute("id", "turn-4-bot")
    )
    expect(
      screen.getByRole("status", { name: "Registro histórico" })
    ).toHaveTextContent("Registro histórico")
    expect(tab(/histórico/i)).toHaveAttribute("aria-selected", "true")
  })

  it("exports the stored report, after opening it", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {})
    render(<TestLab source={instant} history={store()} />)
    await openHistory()
    await screen.findByRole("table")
    await rowAction("Teste #001", "Exportar PDF")
    expect(
      screen.getByRole("status", { name: "Registro histórico" })
    ).toHaveTextContent("Registro histórico")
    await waitFor(() => expect(print).toHaveBeenCalledOnce(), { timeout: 2000 })
    // The paper says when that test was done.
    expect(screen.getByText(/teste realizado em/i)).toBeInTheDocument()
  })

  it("closes the stored test when the operator leaves the tab", async () => {
    render(<TestLab source={instant} history={store()} />)
    await openHistory()
    await screen.findByRole("table")
    await rowAction("Teste #001", "Ver laudo")
    await userEvent.click(tab(/configurar/i))
    await openHistory()
    expect(
      screen.getByRole("heading", { name: "Histórico de testes" })
    ).toBeInTheDocument()
  })
})

describe("history and the live test do not mix", () => {
  const seeded = () =>
    createMemoryHistoryStore([makeRecord({ id: "old", number: 1 })])

  it("reading a stored test during a live one leaves the live one untouched", async () => {
    render(<TestLab source={hanging} history={seeded()} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await screen.findByRole("button", { name: "Interromper teste" })
    const live = document.querySelectorAll(
      "#turn-1-bot, #turn-1-customer, [id^=turn-]"
    ).length
    expect(live).toBeGreaterThan(0)

    await openHistory()
    await screen.findByRole("table")
    await rowAction("Teste #001", "Ver conversa")
    await userEvent.click(
      screen.getByRole("button", { name: "Voltar ao histórico" })
    )

    await userEvent.click(tab(/conversa/i))
    // Still running, with every message it had.
    expect(
      screen.getByRole("button", { name: "Interromper teste" })
    ).toBeInTheDocument()
    expect(document.querySelectorAll("[id^=turn-]").length).toBe(live)
  })

  it("does not change the form while a stored test is read", async () => {
    render(<TestLab source={instant} history={seeded()} />)
    await userEvent.click(
      screen.getByRole("radio", { name: /negociador gradual/i })
    )
    await openHistory()
    await screen.findByRole("table")
    await rowAction("Teste #001", "Ver laudo")
    await userEvent.click(
      screen.getByRole("button", { name: "Voltar ao histórico" })
    )
    await userEvent.click(tab(/configurar/i))
    expect(
      screen.getByRole("radio", { name: /negociador gradual/i })
    ).toBeChecked()
  })

  it("blocks repeating while a test is running", async () => {
    render(<TestLab source={hanging} history={seeded()} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await screen.findByRole("button", { name: "Interromper teste" })
    await openHistory()
    await screen.findByRole("table")
    await userEvent.click(
      screen.getByRole("button", { name: "Ações de Teste #001" })
    )
    expect(
      await screen.findByRole("menuitem", { name: "Repetir teste" })
    ).toHaveAttribute("aria-disabled", "true")
  })
})

describe("repeating a stored test", () => {
  it("runs it again with its own rules and seed, as a new execution", async () => {
    const requests: TestRequest[] = []
    const source: TestEventSource = {
      simulated: true,
      async *run(request) {
        requests.push(request)
        for (const event of fakeEvents) yield event
      },
    }
    const rules = { ...demoRequest.rules, maxDiscountPercent: 25 }
    const original = makeRecord({
      id: "old",
      number: 1,
      seed: 7,
      request: { ...demoRequest, rules, seed: 7 },
    })
    const memory = createMemoryHistoryStore([original])
    render(<TestLab source={source} history={memory} />)
    await openHistory()
    await screen.findByRole("table")
    await rowAction("Teste #001", "Repetir teste")

    expect(tab(/conversa/i)).toHaveAttribute("aria-selected", "true")
    await screen.findByRole("button", { name: "Ver laudo" })
    expect(requests).toHaveLength(1)
    expect(requests[0].rules.maxDiscountPercent).toBe(25)
    expect(requests[0].seed).toBe(7)

    // The new run is a second record, compared with the score of the first. The first is intact.
    await userEvent.click(screen.getByRole("button", { name: "Ver laudo" }))
    expect(
      screen.getByRole("region", { name: /teste anterior/i })
    ).toBeInTheDocument()
    await openHistory()
    const table = await screen.findByRole("table")
    expect(within(table).getByText("Teste #002")).toBeInTheDocument()
    expect(memory.records.find((r) => r.id === "old")).toEqual(original)
  })
})
