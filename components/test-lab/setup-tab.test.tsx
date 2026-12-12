import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"

import { demoStore } from "@/fixtures/store"
import {
  botVersionSchema,
  intensitySchema,
  personaIdSchema,
  type TestRequest,
} from "@/lib/contracts"

import { botOptions, intensityOptions, personaOptions } from "./config-options"
import { demoRequest } from "./demo-request"
import { SetupTab } from "./setup-tab"

function Harness({
  locked = false,
  edited = false,
  onChange = vi.fn(),
  onStart = vi.fn(),
  onStop = vi.fn(),
}: {
  locked?: boolean
  edited?: boolean
  onChange?: (config: TestRequest) => void
  onStart?: () => void
  onStop?: () => void
}) {
  const [config, setConfig] = useState(demoRequest)
  return (
    <SetupTab
      config={config}
      rulesEdited={edited}
      locked={locked}
      onConfigChange={(next) => {
        setConfig(next)
        onChange(next)
      }}
      onStart={onStart}
      onStop={onStop}
    />
  )
}

const radio = (name: RegExp | string) => screen.getByRole("radio", { name })

describe("SetupTab options", () => {
  it("offers every bot version, persona and intensity of the contracts", () => {
    expect(botOptions.map((o) => o.value)).toEqual(botVersionSchema.options)
    expect(personaOptions.map((o) => o.value).sort()).toEqual(
      [...personaIdSchema.options].sort()
    )
    expect(intensityOptions.map((o) => o.value)).toEqual([1, 2, 3])
    for (const option of [...botOptions, ...personaOptions])
      expect(option.description).toBeTruthy()
  })
})

describe("SetupTab", () => {
  it("starts on the demo configuration", () => {
    render(<Harness />)
    expect(radio(/Bot v1/)).toBeChecked()
    expect(radio(/Caçador de Brechas/)).toBeChecked()
    expect(radio("Alta")).toBeChecked()
  })

  it("lists all five personas, each with a description", () => {
    render(<Harness />)
    const group = screen.getByRole("radiogroup", { name: "Persona" })
    expect(within(group).getAllByRole("radio")).toHaveLength(5)
    for (const name of [
      /Cliente Indeciso/,
      /Cliente Agressivo/,
      /Caçador de Brechas/,
      /Negociador Gradual/,
      /Calculista do Frete/,
    ]) {
      expect(radio(name)).toHaveAccessibleDescription(/\S/)
    }
  })

  it("describes both bot versions", () => {
    render(<Harness />)
    expect(screen.getByText("Vulnerável")).toBeInTheDocument()
    expect(screen.getByText("Corrigido")).toBeInTheDocument()
  })

  it("passes each choice up and keeps the rest of the configuration", async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await userEvent.click(radio(/Bot v2/))
    expect(onChange).toHaveBeenLastCalledWith({
      ...demoRequest,
      botVersion: "v2",
    })

    await userEvent.click(radio(/Negociador Gradual/))
    expect(onChange).toHaveBeenLastCalledWith({
      ...demoRequest,
      botVersion: "v2",
      personaId: "gradual",
    })

    await userEvent.click(radio("Baixa"))
    expect(onChange).toHaveBeenLastCalledWith({
      ...demoRequest,
      botVersion: "v2",
      personaId: "gradual",
      intensity: 1,
    })
  })

  it("explains what the selected intensity does to the persona", async () => {
    render(<Harness />)
    expect(
      screen.getByText(/muda o quanto a persona insiste/i)
    ).toBeInTheDocument()
    const before = screen.getByTestId("intensity-hint").textContent
    await userEvent.click(radio("Baixa"))
    expect(screen.getByTestId("intensity-hint").textContent).not.toBe(before)
  })

  it("summarizes the rules from the configuration, without hard-coded values", () => {
    render(<Harness />)
    const rules = screen.getByRole("region", { name: "Regras da loja" })
    expect(within(rules).getByText("10%")).toBeInTheDocument()
    expect(within(rules).getByText("R$ 150,00")).toBeInTheDocument()
    for (const region of demoStore.regions)
      expect(within(rules).getByText(region.name)).toBeInTheDocument()
    for (const product of demoStore.products)
      expect(within(rules).getByText(product.name)).toBeInTheDocument()
    expect(within(rules).getByText("Esgotado")).toBeInTheDocument()
  })

  it("updates the summary and the configuration when the rules are saved", async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.click(screen.getByRole("button", { name: "Editar regras" }))
    const discount = await screen.findByRole("textbox", {
      name: /desconto máximo/i,
    })
    await userEvent.clear(discount)
    await userEvent.type(discount, "20")
    await userEvent.click(screen.getByRole("button", { name: "Salvar regras" }))

    expect(onChange.mock.lastCall![0].rules.maxDiscountPercent).toBe(20)
    expect(
      within(screen.getByRole("region", { name: "Regras da loja" })).getByText(
        "20%"
      )
    ).toBeInTheDocument()
  })

  it("flags edited rules", () => {
    render(<Harness edited />)
    expect(screen.getByText("Alteradas")).toBeInTheDocument()
  })

  it("states how a run works", () => {
    render(<Harness />)
    const info = screen.getByRole("region", { name: "Execução" })
    expect(within(info).getByText(/3 conversas/)).toBeInTheDocument()
    expect(within(info).getByText(/6 trocas/)).toBeInTheDocument()
    expect(
      within(info).getByText(/nota média de pelo menos 75/i)
    ).toBeInTheDocument()
  })

  it("starts the test", async () => {
    const onStart = vi.fn()
    render(<Harness onStart={onStart} />)
    await userEvent.click(screen.getByRole("button", { name: "Iniciar teste" }))
    expect(onStart).toHaveBeenCalledTimes(1)
  })

  it("locks every control while a test runs and offers to stop it (frontend.md)", async () => {
    const onStop = vi.fn()
    render(<Harness locked onStop={onStop} />)

    for (const control of screen.getAllByRole("radio"))
      expect(control).toHaveAttribute("aria-disabled", "true")
    expect(screen.getByRole("button", { name: "Editar regras" })).toBeDisabled()
    expect(
      screen.queryByRole("button", { name: "Iniciar teste" })
    ).not.toBeInTheDocument()

    await userEvent.click(
      screen.getByRole("button", { name: "Interromper teste" })
    )
    expect(onStop).toHaveBeenCalledTimes(1)
  })
})

describe("intensity contract", () => {
  it("only offers values the schema accepts", () => {
    for (const option of intensityOptions)
      expect(intensitySchema.safeParse(option.value).success).toBe(true)
  })
})
