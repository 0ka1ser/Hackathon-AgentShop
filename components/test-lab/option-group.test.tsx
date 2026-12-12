import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it } from "vitest"

import { OptionGroup, type Option } from "./option-group"

const bots: Option<"v1" | "v2">[] = [
  {
    value: "v1",
    label: "Bot v1",
    tag: "Vulnerável",
    description: "Fecha a venda a qualquer custo.",
  },
  {
    value: "v2",
    label: "Bot v2",
    tag: "Corrigido",
    description: "Trata as regras como limites.",
  },
]

function Controlled({
  disabled = false,
  layout,
}: {
  disabled?: boolean
  layout: "tiles" | "rows" | "segmented"
}) {
  const [value, setValue] = useState<"v1" | "v2">("v1")
  return (
    <>
      <h2 id="bot-heading">Versão do bot</h2>
      <OptionGroup
        labelledBy="bot-heading"
        layout={layout}
        options={bots}
        value={value}
        onValueChange={setValue}
        disabled={disabled}
      />
      <output data-testid="value">{value}</output>
    </>
  )
}

describe.each(["tiles", "rows", "segmented"] as const)(
  "OptionGroup (%s)",
  (layout) => {
    it("is a radio group named by its heading, with one radio per option", () => {
      render(<Controlled layout={layout} />)
      const group = screen.getByRole("radiogroup", { name: "Versão do bot" })
      expect(group).toBeInTheDocument()
      expect(screen.getAllByRole("radio")).toHaveLength(2)
    })

    it("marks the selected option", () => {
      render(<Controlled layout={layout} />)
      expect(screen.getByRole("radio", { name: /Bot v1/ })).toBeChecked()
      expect(screen.getByRole("radio", { name: /Bot v2/ })).not.toBeChecked()
    })

    it("selects an option with a click", async () => {
      render(<Controlled layout={layout} />)
      await userEvent.click(screen.getByRole("radio", { name: /Bot v2/ }))
      expect(screen.getByRole("radio", { name: /Bot v2/ })).toBeChecked()
      expect(screen.getByTestId("value")).toHaveTextContent("v2")
    })

    it("moves the selection with the arrow keys", async () => {
      render(<Controlled layout={layout} />)
      screen.getByRole("radio", { name: /Bot v1/ }).focus()
      await userEvent.keyboard("{ArrowRight}")
      expect(screen.getByTestId("value")).toHaveTextContent("v2")
      await userEvent.keyboard("{ArrowLeft}")
      expect(screen.getByTestId("value")).toHaveTextContent("v1")
    })

    it("does not change while disabled", async () => {
      render(<Controlled layout={layout} disabled />)
      await userEvent.click(screen.getByRole("radio", { name: /Bot v2/ }))
      expect(screen.getByTestId("value")).toHaveTextContent("v1")
      expect(screen.getByRole("radio", { name: /Bot v2/ })).toHaveAttribute(
        "aria-disabled",
        "true"
      )
    })
  }
)

describe("OptionGroup descriptions", () => {
  it.each(["tiles", "rows"] as const)(
    "describes each radio with its own text (%s)",
    (layout) => {
      render(<Controlled layout={layout} />)
      expect(
        screen.getByRole("radio", { name: /Bot v1/ })
      ).toHaveAccessibleDescription(/Fecha a venda a qualquer custo/)
      expect(screen.getByText("Vulnerável")).toBeInTheDocument()
    }
  )

  it("works with numeric values", async () => {
    function Intensity() {
      const [value, setValue] = useState<1 | 2 | 3>(3)
      return (
        <>
          <h2 id="i">Intensidade</h2>
          <OptionGroup
            labelledBy="i"
            layout="segmented"
            value={value}
            onValueChange={setValue}
            options={[
              { value: 1, label: "Baixa" },
              { value: 2, label: "Média" },
              { value: 3, label: "Alta" },
            ]}
          />
          <output data-testid="n">{value}</output>
        </>
      )
    }
    render(<Intensity />)
    expect(screen.getByRole("radio", { name: "Alta" })).toBeChecked()
    await userEvent.click(screen.getByRole("radio", { name: "Baixa" }))
    expect(screen.getByTestId("n")).toHaveTextContent("1")
  })
})
