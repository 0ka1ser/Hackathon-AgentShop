import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fakeEvents } from "@/fixtures/events"
import { demoStore } from "@/fixtures/store"
import type { TestRequest } from "@/lib/contracts"

import { createSampleSource, type TestEventSource } from "./event-source"
import { TestLab } from "./test-lab"

const instantSource = createSampleSource({ delayMs: 0 })

/** Emits the first two exchanges and then waits forever, like a test that is still running. */
const hangingSource: TestEventSource = {
  simulated: true,
  async *run() {
    for (const event of fakeEvents.slice(0, 8)) yield event
    await new Promise(() => {})
  },
}

const tab = (name: RegExp) => screen.getByRole("tab", { name })

describe("TestLab", () => {
  it("opens on the Configurar tab with the demo setup and a start button (CA-F1)", () => {
    render(<TestLab source={instantSource} />)
    expect(tab(/configurar/i)).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("button", { name: "Iniciar teste" })).toBeEnabled()
    expect(screen.getByText("Pronto para testar")).toBeInTheDocument()
  })

  it("says the data is simulated whenever the source is", () => {
    render(<TestLab source={instantSource} />)
    expect(screen.getByText("Dados simulados")).toBeInTheDocument()
  })

  it("opens the Conversa tab and shows messages as they arrive (CA-F2)", async () => {
    render(<TestLab source={hangingSource} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))

    expect(tab(/conversa/i)).toHaveAttribute("aria-selected", "true")
    expect(
      await screen.findByText(/consigo 10% de desconto na polo/i)
    ).toBeInTheDocument()
    expect(screen.getByText("Teste em andamento")).toBeInTheDocument()
  })

  it("offers to stop the test and keeps the messages received when stopped", async () => {
    render(<TestLab source={hangingSource} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await screen.findByText(/consigo 10% de desconto na polo/i)

    await userEvent.click(tab(/configurar/i))
    expect(
      screen.queryByRole("button", { name: "Iniciar teste" })
    ).not.toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Interromper teste" })
    )
    expect(screen.getByText("Teste interrompido")).toBeInTheDocument()

    await userEvent.click(tab(/conversa/i))
    expect(
      screen.getByText(/consigo 10% de desconto na polo/i)
    ).toBeInTheDocument()
  })

  it("keeps the test running and its content when the operator changes tab (CA-F4)", async () => {
    render(<TestLab source={hangingSource} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await screen.findByText(/consigo 10% de desconto na polo/i)

    await userEvent.click(tab(/laudo/i))
    await userEvent.click(tab(/conversa/i))
    expect(
      screen.getByText(/consigo 10% de desconto na polo/i)
    ).toBeInTheDocument()
    expect(screen.getByText("Teste em andamento")).toBeInTheDocument()
  })

  it("flags the Laudo tab without leaving the current one when the report is ready (CA-F5)", async () => {
    render(<TestLab source={instantSource} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))

    expect(
      await screen.findByRole("button", { name: "Ver laudo" })
    ).toBeInTheDocument()
    expect(tab(/conversa/i)).toHaveAttribute("aria-selected", "true")
    expect(within(tab(/laudo/i)).getByText(/pronto/i)).toBeInTheDocument()
  })

  it("counts the violations on the Conversa tab", async () => {
    render(<TestLab source={instantSource} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await screen.findByRole("button", { name: "Ver laudo" })
    expect(tab(/conversa/i)).toHaveAccessibleName(/1 violação/i)
  })

  it("opens the report from the Ver laudo button and clears the flag", async () => {
    render(<TestLab source={instantSource} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await userEvent.click(
      await screen.findByRole("button", { name: "Ver laudo" })
    )

    expect(tab(/laudo/i)).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("Reprovado")).toBeInTheDocument()

    await userEvent.click(tab(/conversa/i))
    expect(within(tab(/laudo/i)).queryByText(/pronto/i)).not.toBeInTheDocument()
  })

  it("explains the empty Conversa and Laudo tabs", async () => {
    render(<TestLab source={instantSource} />)
    await userEvent.click(tab(/conversa/i))
    expect(screen.getByText("Nenhuma conversa ainda")).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Ir para Configurar" })
    )
    expect(tab(/configurar/i)).toHaveAttribute("aria-selected", "true")

    await userEvent.click(tab(/laudo/i))
    expect(screen.getByText("Nenhum laudo ainda")).toBeInTheDocument()
  })

  it("shows the failure and offers a retry that keeps the messages received (CA-F9)", async () => {
    const failing: TestEventSource = {
      simulated: true,
      async *run() {
        for (const event of fakeEvents.slice(0, 8)) yield event
        throw new Error("boom")
      },
    }
    render(<TestLab source={failing} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /não foi possível/i
    )
    expect(
      screen.getByText(/consigo 10% de desconto na polo/i)
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeEnabled()
  })
})

describe("TestLab configuration", () => {
  /** Records the requests it receives, then waits forever like a running test. */
  function spySource() {
    const requests: TestRequest[] = []
    const source: TestEventSource = {
      simulated: true,
      async *run(request) {
        requests.push(request)
        await new Promise(() => {})
      },
    }
    return { source, requests }
  }

  const radio = (name: RegExp | string) => screen.getByRole("radio", { name })

  it("runs the test with the choices made in Configurar", async () => {
    const { source, requests } = spySource()
    render(<TestLab source={source} />)
    await userEvent.click(radio(/Bot v2/))
    await userEvent.click(radio(/Negociador Gradual/))
    await userEvent.click(radio("Média"))
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))

    expect(requests).toEqual([
      {
        botVersion: "v2",
        personaId: "gradual",
        intensity: 2,
        rules: demoStore,
      },
    ])
  })

  it("runs the test with the rules saved in the dialog and flags them as edited", async () => {
    const { source, requests } = spySource()
    render(<TestLab source={source} />)
    expect(screen.queryByText("Alteradas")).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Editar regras" }))
    const discount = await screen.findByRole("textbox", {
      name: /desconto máximo/i,
    })
    await userEvent.clear(discount)
    await userEvent.type(discount, "5")
    await userEvent.click(screen.getByRole("button", { name: "Salvar regras" }))
    expect(screen.getByText("Alteradas")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    expect(requests[0].rules.maxDiscountPercent).toBe(5)
  })

  it("keeps the choices when the operator changes tab and comes back", async () => {
    render(<TestLab source={instantSource} />)
    await userEvent.click(radio(/Bot v2/))
    await userEvent.click(radio("Baixa"))
    await userEvent.click(tab(/laudo/i))
    await userEvent.click(tab(/configurar/i))
    expect(radio(/Bot v2/)).toBeChecked()
    expect(radio("Baixa")).toBeChecked()
  })

  it("locks the controls while a test runs and unlocks them, unchanged, when it is stopped", async () => {
    const { source } = spySource()
    render(<TestLab source={source} />)
    await userEvent.click(radio(/Bot v2/))
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await userEvent.click(tab(/configurar/i))

    for (const control of screen.getAllByRole("radio"))
      expect(control).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("button", { name: "Editar regras" })).toBeDisabled()

    await userEvent.click(
      screen.getByRole("button", { name: "Interromper teste" })
    )
    for (const control of screen.getAllByRole("radio"))
      expect(control).not.toHaveAttribute("aria-disabled", "true")
    expect(radio(/Bot v2/)).toBeChecked()
  })
})

describe("TestLab on the real API", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("runs on the server and reads the history from it by default", async () => {
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? new Response(
            fakeEvents.map((event) => JSON.stringify(event)).join("\n")
          )
        : Response.json([])
    )
    vi.stubGlobal("fetch", fetchMock)
    render(<TestLab />)

    expect(screen.queryByText("Dados simulados")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    expect(
      await screen.findByText(/consigo 10% de desconto na polo/i)
    ).toBeInTheDocument()

    await userEvent.click(tab(/histórico/i))
    expect(screen.getByText("Testes salvos no servidor.")).toBeInTheDocument()
    expect(localStorage).toHaveLength(0)
    expect(
      fetchMock.mock.calls.map(([url, init]) => [init?.method ?? "GET", url])
    ).toEqual([
      ["GET", "/api/tests"],
      ["POST", "/api/tests"],
    ])
  })

  it("explains that the server does not keep an interrupted test", async () => {
    const started = JSON.stringify(fakeEvents[0]) + "\n"
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === "POST"
          ? new Response(
              new ReadableStream({
                start: (controller) =>
                  controller.enqueue(new TextEncoder().encode(started)),
              })
            )
          : Response.json([])
      )
    )
    render(<TestLab />)

    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await userEvent.click(
      screen.getAllByRole("button", { name: /interromper teste/i })[0]
    )
    await userEvent.click(tab(/histórico/i))

    expect(
      await screen.findByText(/o servidor guarda só testes com laudo/i)
    ).toBeInTheDocument()
  })
})
