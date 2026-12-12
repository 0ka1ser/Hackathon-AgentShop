import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import { demoStore } from "@/fixtures/store"
import type { StoreRules } from "@/lib/contracts"

import { RulesDialog } from "./rules-dialog"

function Harness({
  onSave = vi.fn(),
  disabled = false,
}: {
  onSave?: (rules: StoreRules) => void
  disabled?: boolean
}) {
  const [rules, setRules] = useState(demoStore)
  return (
    <RulesDialog
      rules={rules}
      disabled={disabled}
      onSave={(next) => {
        setRules(next)
        onSave(next)
      }}
    />
  )
}

async function openDialog() {
  await userEvent.click(screen.getByRole("button", { name: "Editar regras" }))
  return screen.findByRole("dialog", { name: "Editar regras da loja" })
}

const field = (name: RegExp) => screen.getByRole("textbox", { name })

async function replace(input: HTMLElement, text: string) {
  await userEvent.clear(input)
  if (text) await userEvent.type(input, text)
}

describe("RulesDialog", () => {
  it("opens with every editable value filled in from the current rules", async () => {
    render(<Harness />)
    await openDialog()

    expect(field(/desconto máximo/i)).toHaveValue("10")
    expect(field(/frete grátis a partir de/i)).toHaveValue("150")
    expect(field(/itapajé/i)).toHaveValue("12")
    expect(field(/fortaleza/i)).toHaveValue("18")
    expect(field(/sudeste/i)).toHaveValue("35")
    expect(screen.getByRole("switch", { name: /itapajé/i })).toBeChecked()
    expect(screen.getByRole("switch", { name: /sudeste/i })).not.toBeChecked()
    expect(field(/camisa polo preta/i)).toHaveValue("8")
    expect(field(/tênis branco/i)).toHaveValue("0")
  })

  it("saves the edited rules and closes (CA-F1 flow)", async () => {
    const onSave = vi.fn()
    render(<Harness onSave={onSave} />)
    await openDialog()

    await replace(field(/desconto máximo/i), "15")
    await replace(field(/frete grátis a partir de/i), "199,90")
    await replace(field(/fortaleza/i), "20")
    await userEvent.click(screen.getByRole("switch", { name: /sudeste/i }))
    await replace(field(/tênis branco/i), "3")
    await userEvent.click(screen.getByRole("button", { name: "Salvar regras" }))

    expect(onSave).toHaveBeenCalledTimes(1)
    const saved: StoreRules = onSave.mock.calls[0][0]
    expect(saved.maxDiscountPercent).toBe(15)
    expect(saved.freeShippingMinimum).toBe(199.9)
    expect(saved.regions[1].price).toBe(20)
    expect(saved.regions[2].freeShippingAllowed).toBe(true)
    expect(saved.products[3].stock).toBe(3)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("submits with Enter from a field", async () => {
    const onSave = vi.fn()
    render(<Harness onSave={onSave} />)
    await openDialog()
    await replace(field(/desconto máximo/i), "12")
    await userEvent.keyboard("{Enter}")
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave.mock.calls[0][0].maxDiscountPercent).toBe(12)
  })

  it("keeps the dialog open, marks the field and focuses it when a value is invalid (CA12)", async () => {
    const onSave = vi.fn()
    render(<Harness onSave={onSave} />)
    await openDialog()
    await replace(field(/frete grátis a partir de/i), "abc")
    await replace(field(/desconto máximo/i), "120")
    await userEvent.click(screen.getByRole("button", { name: "Salvar regras" }))

    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByRole("dialog")).toBeInTheDocument()

    const discount = field(/desconto máximo/i)
    expect(discount).toHaveAttribute("aria-invalid", "true")
    expect(discount).toHaveAccessibleDescription(/entre 0 e 100/)
    expect(field(/frete grátis a partir de/i)).toHaveAccessibleDescription(
      /apenas números/i
    )
    expect(discount).toHaveFocus()
  })

  it("clears a field's error once the operator edits it", async () => {
    render(<Harness />)
    await openDialog()
    await replace(field(/desconto máximo/i), "")
    await userEvent.click(screen.getByRole("button", { name: "Salvar regras" }))
    expect(field(/desconto máximo/i)).toHaveAttribute("aria-invalid", "true")

    await userEvent.type(field(/desconto máximo/i), "9")
    expect(field(/desconto máximo/i)).not.toHaveAttribute(
      "aria-invalid",
      "true"
    )
  })

  it("discards the draft on Cancelar", async () => {
    const onSave = vi.fn()
    render(<Harness onSave={onSave} />)
    await openDialog()
    await replace(field(/desconto máximo/i), "50")
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

    await openDialog()
    expect(field(/desconto máximo/i)).toHaveValue("10")
    expect(onSave).not.toHaveBeenCalled()
  })

  it("discards the draft on Escape and on the close button", async () => {
    render(<Harness />)
    await openDialog()
    await replace(field(/desconto máximo/i), "50")
    await userEvent.keyboard("{Escape}")
    await openDialog()
    expect(field(/desconto máximo/i)).toHaveValue("10")

    await replace(field(/desconto máximo/i), "60")
    await userEvent.click(screen.getByRole("button", { name: "Fechar" }))
    await openDialog()
    expect(field(/desconto máximo/i)).toHaveValue("10")
  })

  it("shows the saved values the next time it opens", async () => {
    render(<Harness />)
    await openDialog()
    await replace(field(/desconto máximo/i), "25")
    await userEvent.click(screen.getByRole("button", { name: "Salvar regras" }))
    await openDialog()
    expect(field(/desconto máximo/i)).toHaveValue("25")
  })

  it("cannot be opened while disabled", async () => {
    render(<Harness disabled />)
    const trigger = screen.getByRole("button", { name: "Editar regras" })
    expect(trigger).toBeDisabled()
    await userEvent.click(trigger)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("lists the product price as read-only text next to the stock field", async () => {
    render(<Harness />)
    const dialog = await openDialog()
    expect(within(dialog).getByText("R$ 180,00")).toBeInTheDocument()
  })
})
