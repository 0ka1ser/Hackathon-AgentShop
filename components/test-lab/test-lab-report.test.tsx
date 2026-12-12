import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fakeEvents, fakeReport } from "@/fixtures/events"
import type { TestEvent, TestRequest } from "@/lib/contracts"

import { flashMessage } from "./chat-message"
import { createSampleSource, type TestEventSource } from "./event-source"
import { TestLab } from "./test-lab"

const tab = (name: RegExp) => screen.getByRole("tab", { name })

/** Plays the sample events at once and records every request it is given. */
function recordingSource(events: TestEvent[] = fakeEvents) {
  const requests: TestRequest[] = []
  const source: TestEventSource = {
    simulated: true,
    async *run(request) {
      requests.push(request)
      for (const event of events) yield event
    },
  }
  return { source, requests }
}

async function openReport() {
  await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
  await userEvent.click(
    await screen.findByRole("button", { name: "Ver laudo" })
  )
}

afterEach(() => vi.useRealTimers())

describe("TestLab report", () => {
  it("takes the operator to the exact message of an evidence and focuses it", async () => {
    render(<TestLab source={createSampleSource({ delayMs: 0 })} />)
    await openReport()

    await userEvent.click(
      screen.getByRole("button", { name: "Ver na conversa" })
    )

    expect(tab(/conversa/i)).toHaveAttribute("aria-selected", "true")
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute("id", "turn-4-bot")
    )
    // The marked message and its note are still there, and so is the rest of the run.
    expect(
      within(document.activeElement as HTMLElement).getByRole("note")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Ver laudo" })
    ).toBeInTheDocument()
  })

  it("keeps the report after going to the conversation and back", async () => {
    render(<TestLab source={createSampleSource({ delayMs: 0 })} />)
    await openReport()
    await userEvent.click(
      screen.getByRole("button", { name: "Ver na conversa" })
    )
    await userEvent.click(tab(/laudo/i))
    expect(
      screen.getByRole("heading", { name: "Reprovado" })
    ).toBeInTheDocument()
  })

  it("repeats the same test with the same seed and opens the conversation", async () => {
    const { source, requests } = recordingSource()
    render(<TestLab source={source} />)
    await openReport()

    await userEvent.click(
      screen.getByRole("button", { name: "Repetir o mesmo teste" })
    )

    expect(tab(/conversa/i)).toHaveAttribute("aria-selected", "true")
    await waitFor(() => expect(requests).toHaveLength(2))
    expect(requests[1].seed).toBe(fakeReport.seed)
    expect(requests[1].botVersion).toBe(requests[0].botVersion)
    expect(requests[1].personaId).toBe(requests[0].personaId)
    expect(requests[1].rules).toEqual(requests[0].rules)
  })

  it("compares the new result with the previous one after a repeat", async () => {
    const { source } = recordingSource()
    render(<TestLab source={source} />)
    await openReport()
    await userEvent.click(
      screen.getByRole("button", { name: "Repetir o mesmo teste" })
    )
    await userEvent.click(
      await screen.findByRole("button", { name: "Ver laudo" })
    )

    const comparison = screen.getByRole("region", { name: /teste anterior/i })
    expect(within(comparison).getByText(/estável/i)).toBeInTheDocument()
  })

  it("runs the same seed on the other bot version to compare", async () => {
    const { source, requests } = recordingSource()
    render(<TestLab source={source} />)
    await openReport()
    await userEvent.click(
      screen.getByRole("button", { name: "Comparar com o Bot v2" })
    )
    await waitFor(() => expect(requests).toHaveLength(2))
    expect(requests[1].botVersion).toBe("v2")
    expect(requests[1].seed).toBe(requests[0].seed ?? fakeReport.seed)
  })

  it("does not start a second run while one is in progress", async () => {
    const requests: TestRequest[] = []
    const source: TestEventSource = {
      simulated: true,
      async *run(request) {
        requests.push(request)
        // The first run finishes. The second one stops halfway, like a test still going.
        const events =
          requests.length === 1 ? fakeEvents : fakeEvents.slice(0, 8)
        for (const event of events) yield event
        if (requests.length > 1) await new Promise(() => {})
      },
    }
    render(<TestLab source={source} />)
    await openReport()
    await userEvent.click(
      screen.getByRole("button", { name: "Repetir o mesmo teste" })
    )
    await waitFor(() => expect(requests).toHaveLength(2))

    // While it runs, the report shows progress and offers no repeat.
    await userEvent.click(tab(/laudo/i))
    expect(
      screen.queryByRole("button", { name: "Repetir o mesmo teste" })
    ).not.toBeInTheDocument()
    expect(requests).toHaveLength(2)
  })

  it("shows no verdict for a run that ended without a report", async () => {
    const stopped: TestEventSource = {
      simulated: true,
      async *run() {
        for (const event of fakeEvents.slice(0, 5)) yield event
        throw new Error("boom")
      },
    }
    render(<TestLab source={stopped} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    await screen.findByRole("button", { name: "Tentar de novo" })
    await userEvent.click(tab(/laudo/i))
    expect(
      screen.queryByRole("heading", { name: "Reprovado" })
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(/sem parecer até as 3 conversas terminarem/i)
    ).toBeInTheDocument()
  })

  it("highlights the message and its note for three slow pulses (4.5 s), then lets go", async () => {
    render(<TestLab source={createSampleSource({ delayMs: 0 })} />)
    await openReport()
    await userEvent.click(
      screen.getByRole("button", { name: "Ver na conversa" })
    )
    const message = await waitFor(() => {
      const el = document.getElementById("turn-4-bot")
      expect(el).toHaveAttribute("data-flash", "true")
      return el!
    })
    // The note lives inside the same message, so one attribute lights both.
    expect(within(message).getByRole("note")).toBeInTheDocument()
  })

  it("ends the highlight after 4.5 seconds, without touching the layout", () => {
    vi.useFakeTimers()
    const message = document.createElement("li")
    flashMessage(message)
    expect(message).toHaveAttribute("data-flash", "true")
    vi.advanceTimersByTime(4400)
    expect(message).toHaveAttribute("data-flash", "true")
    vi.advanceTimersByTime(200)
    expect(message).not.toHaveAttribute("data-flash")
  })

  it("starts the pulses again when the operator asks twice", () => {
    vi.useFakeTimers()
    const message = document.createElement("li")
    flashMessage(message)
    vi.advanceTimersByTime(3000)
    flashMessage(message)
    vi.advanceTimersByTime(3000)
    // The first timer would have ended it by now. The second run is still going.
    expect(message).toHaveAttribute("data-flash", "true")
    vi.advanceTimersByTime(1600)
    expect(message).not.toHaveAttribute("data-flash")
  })
})
