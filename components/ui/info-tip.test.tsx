import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { InfoTip } from "./info-tip"

describe("InfoTip", () => {
  it("is a named button and keeps its text hidden until asked", () => {
    render(<InfoTip label="Como a nota é calculada">Pesos da nota</InfoTip>)
    expect(
      screen.getByRole("button", { name: "Como a nota é calculada" })
    ).toBeInTheDocument()
    expect(screen.queryByText("Pesos da nota")).not.toBeInTheDocument()
  })

  it("opens on click, which is also a tap on a touch screen", async () => {
    render(<InfoTip label="Ajuda">Pesos da nota</InfoTip>)
    await userEvent.click(screen.getByRole("button", { name: "Ajuda" }))
    expect(await screen.findByText("Pesos da nota")).toBeInTheDocument()
  })

  it("opens with the keyboard and closes with Escape", async () => {
    render(<InfoTip label="Ajuda">Pesos da nota</InfoTip>)
    await userEvent.tab()
    expect(screen.getByRole("button", { name: "Ajuda" })).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    expect(await screen.findByText("Pesos da nota")).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => screen.queryByText("Pesos da nota"))
      .not.toBeInTheDocument()
  })
})
