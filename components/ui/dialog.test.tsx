import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog"

function Example({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
  return (
    <Dialog onOpenChange={onOpenChange}>
      <DialogTrigger>Abrir regras</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar regras</DialogTitle>
          <DialogDescription>Vale para os próximos testes.</DialogDescription>
        </DialogHeader>
        <DialogBody>Conteúdo</DialogBody>
        <DialogFooter>
          <DialogClose>Cancelar</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

describe("Dialog", () => {
  it("stays closed until the trigger is used", () => {
    render(<Example />)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("opens from the trigger, named by its title and described by its description", async () => {
    render(<Example />)
    await userEvent.click(screen.getByRole("button", { name: "Abrir regras" }))

    const dialog = await screen.findByRole("dialog", { name: "Editar regras" })
    expect(dialog).toHaveAccessibleDescription("Vale para os próximos testes.")
    expect(screen.getByText("Conteúdo")).toBeInTheDocument()
  })

  it("closes with Escape", async () => {
    const onOpenChange = vi.fn()
    render(<Example onOpenChange={onOpenChange} />)
    await userEvent.click(screen.getByRole("button", { name: "Abrir regras" }))
    await screen.findByRole("dialog")

    await userEvent.keyboard("{Escape}")
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("closes from the close button in the corner and from a DialogClose", async () => {
    render(<Example />)
    await userEvent.click(screen.getByRole("button", { name: "Abrir regras" }))
    await screen.findByRole("dialog")
    await userEvent.click(screen.getByRole("button", { name: "Fechar" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Abrir regras" }))
    await screen.findByRole("dialog")
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
