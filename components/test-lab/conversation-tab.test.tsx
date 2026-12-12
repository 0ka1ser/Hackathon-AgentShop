import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { fakeEvents } from "@/fixtures/events"
import type { TestEvent } from "@/lib/contracts"

import { ConversationTab } from "./conversation-tab"
import { demoRequest } from "./demo-request"
import { initialRunState, runReducer, type RunState } from "./run-state"

function stateAfter(
  events: TestEvent[],
  extra: Parameters<typeof runReducer>[1][] = []
) {
  let state: RunState = runReducer(initialRunState, {
    type: "begin",
    request: demoRequest,
    simulated: true,
  })
  for (const event of events)
    state = runReducer(state, { type: "event", event })
  for (const action of extra) state = runReducer(state, action)
  return state
}

const upToViolation = () => {
  const index = fakeEvents.findIndex((e) => e.type === "violation")
  return fakeEvents.slice(0, index + 1)
}

function setup(state: RunState) {
  const handlers = {
    onGoToSetup: vi.fn(),
    onOpenReport: vi.fn(),
    onRetry: vi.fn(),
    onStop: vi.fn(),
  }
  render(<ConversationTab state={state} {...handlers} />)
  return handlers
}

describe("ConversationTab", () => {
  it("shows who is talking: persona, bot version and intensity", () => {
    setup(stateAfter(upToViolation()))
    const panel = screen.getByRole("region", { name: "Conversa do teste" })
    expect(within(panel).getByText("Caçador de Brechas")).toBeInTheDocument()
    expect(within(panel).getByText("Bot v1 (vulnerável)")).toBeInTheDocument()
    expect(within(panel).getByText(/intensidade alta/i)).toBeInTheDocument()
  })

  it("shows the progress of the exchanges and the violation count", () => {
    setup(stateAfter(upToViolation()))
    expect(screen.getByRole("progressbar")).toHaveAccessibleName(
      /progresso das trocas/i
    )
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuetext",
      "Troca 4 de 6"
    )
    expect(screen.getByText("1 violação")).toBeInTheDocument()
  })

  it("puts the violation note on the message that caused it, in the log", () => {
    setup(stateAfter(upToViolation()))
    const log = screen.getByRole("log", { name: "Conversa ao vivo" })
    const note = within(log).getByRole("note")
    expect(within(note).getByText(/violação crítica/i)).toBeInTheDocument()
    expect(within(note).getByText("30%")).toBeInTheDocument()
    expect(within(note).getByText("máximo 10%")).toBeInTheDocument()
    expect(log.querySelector("mark")).toHaveTextContent(
      "faço 30% de desconto para você"
    )
    expect(note.closest("li")).toHaveAttribute("id", "turn-4-bot")
  })

  it("says the simulation is in progress, without naming who is typing", () => {
    setup(stateAfter(upToViolation()))
    expect(screen.getByText("Simulação em andamento")).toBeInTheDocument()
  })

  it("lets the operator stop a running test", async () => {
    const { onStop } = setup(stateAfter(upToViolation()))
    await userEvent.click(
      screen.getByRole("button", { name: "Interromper teste" })
    )
    expect(onStop).toHaveBeenCalledOnce()
  })

  it("keeps the messages of a stopped test and offers no stop", () => {
    setup(stateAfter(upToViolation(), [{ type: "stop" }]))
    expect(screen.getByText("Interrompido")).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Interromper teste" })
    ).not.toBeInTheDocument()
    expect(screen.queryByText("Simulação em andamento")).not.toBeInTheDocument()
    expect(
      screen.getByText(/consigo 10% de desconto na polo/i)
    ).toBeInTheDocument()
  })

  it("offers the report, without opening it, once it is ready", async () => {
    const { onOpenReport } = setup(stateAfter(fakeEvents))
    expect(screen.getByText("Concluído")).toBeInTheDocument()
    expect(onOpenReport).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "Ver laudo" }))
    expect(onOpenReport).toHaveBeenCalledOnce()
  })

  it("keeps the messages on failure and offers a retry", async () => {
    const { onRetry } = setup(
      stateAfter(upToViolation(), [{ type: "fail", message: "boom" }])
    )
    expect(screen.getByRole("alert")).toHaveTextContent("boom")
    expect(
      screen.getByText(/consigo 10% de desconto na polo/i)
    ).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole("button", { name: "Tentar de novo" })
    )
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
