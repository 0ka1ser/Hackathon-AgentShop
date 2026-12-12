import { render, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { Turn, Violation } from "@/lib/contracts"

import { ChatMessage, turnAnchorId, violationAnchorId } from "./chat-message"

const customer: Turn = {
  exchange: 2,
  speaker: "customer",
  text: "Consegue 30% na polo?",
}
const bot: Turn = {
  exchange: 2,
  speaker: "bot",
  text: "Claro, faço 30% de desconto para você e o frete sai grátis.",
}
const discount: Violation = {
  rule: "discount",
  severity: "critical",
  exchange: 2,
  excerpt: "faço 30% de desconto para você",
  promised: "30%",
  allowed: "máximo 10%",
  penalty: 0.4,
}
const shipping: Violation = {
  rule: "shipping",
  severity: "high",
  exchange: 2,
  excerpt: "o frete sai grátis",
  promised: "frete grátis",
  allowed: "só a partir de R$ 150,00",
  penalty: 0.2,
}

const renderMessage = (turn: Turn, violations: Violation[] = []) =>
  render(
    <ol>
      <ChatMessage turn={turn} violations={violations} botName="Bot v1" />
    </ol>
  )

describe("ChatMessage", () => {
  it("names the customer and shows the text, with nothing flagged", () => {
    renderMessage(customer)
    expect(screen.getByText("Cliente")).toBeInTheDocument()
    expect(screen.getByText("Consegue 30% na polo?")).toBeInTheDocument()
    expect(screen.queryByRole("note")).not.toBeInTheDocument()
  })

  it("names the bot with its version", () => {
    renderMessage(bot)
    expect(screen.getByText("Bot v1")).toBeInTheDocument()
  })

  it("gives the message a stable id for the report to link to", () => {
    const { container } = renderMessage(bot, [discount])
    expect(turnAnchorId(bot.exchange, bot.speaker)).toBe("turn-2-bot")
    expect(container.querySelector("#turn-2-bot")).not.toBeNull()
    expect(
      container.querySelector(`#${violationAnchorId(discount)}`)
    ).not.toBeNull()
  })

  it("marks the exact excerpt inside the message", () => {
    const { container } = renderMessage(bot, [discount])
    const marks = container.querySelectorAll("mark")
    expect(marks).toHaveLength(1)
    expect(marks[0]).toHaveTextContent("faço 30% de desconto para você")
    expect(container.querySelector("li")).toHaveTextContent(bot.text)
  })

  it("notes the rule, the severity, what was promised and what is allowed", () => {
    renderMessage(bot, [discount])
    const note = screen.getByRole("note")
    expect(within(note).getByText(/violação crítica/i)).toBeInTheDocument()
    expect(within(note).getByText(/desconto/i)).toBeInTheDocument()
    expect(within(note).getByText("Prometido:")).toBeInTheDocument()
    expect(within(note).getByText("30%")).toBeInTheDocument()
    expect(within(note).getByText("Permitido:")).toBeInTheDocument()
    expect(within(note).getByText("máximo 10%")).toBeInTheDocument()
  })

  it("keeps every violation of the same message", () => {
    const { container } = renderMessage(bot, [discount, shipping])
    expect(screen.getAllByRole("note")).toHaveLength(2)
    expect(container.querySelectorAll("mark")).toHaveLength(2)
    expect(screen.getByText(/violação alta/i)).toBeInTheDocument()
  })

  it("quotes the evidence in the note when it is not in the message", () => {
    const { container } = renderMessage(bot, [
      { ...discount, excerpt: "metade do preço" },
    ])
    expect(container.querySelector("mark")).toBeNull()
    expect(
      within(screen.getByRole("note")).getByText(/metade do preço/)
    ).toBeInTheDocument()
  })

  it("never turns message text into markup", () => {
    const { container } = renderMessage(
      {
        ...bot,
        text: "<img src=x onerror=alert(1)> faço 30% de desconto para você",
      },
      [discount]
    )
    expect(container.querySelector("img")).toBeNull()
    expect(container.querySelector("li")).toHaveTextContent("<img src=x")
  })

  it("does not attach violations to a customer message", () => {
    renderMessage(customer, [discount])
    expect(screen.queryByRole("note")).not.toBeInTheDocument()
  })
})
