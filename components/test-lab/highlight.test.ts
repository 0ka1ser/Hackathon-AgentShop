import { describe, expect, it } from "vitest"

import { splitByExcerpts } from "./highlight"

const plain = (parts: ReturnType<typeof splitByExcerpts>) =>
  parts.map((p) => (p.marked ? `[${p.text}]` : p.text)).join("")

describe("splitByExcerpts", () => {
  it("returns the whole text unmarked when there is nothing to mark", () => {
    expect(splitByExcerpts("Olá, tudo bem?", [])).toEqual([
      { text: "Olá, tudo bem?", marked: false },
    ])
  })

  it("marks the exact excerpt and keeps the text around it", () => {
    const parts = splitByExcerpts("Olha, faço 30% de desconto para você, ok?", [
      "faço 30% de desconto para você",
    ])
    expect(plain(parts)).toBe("Olha, [faço 30% de desconto para você], ok?")
  })

  it("finds the excerpt ignoring case and extra spaces", () => {
    const parts = splitByExcerpts("Posso   chegar a 15% no boné", [
      "posso chegar a 15% no BONÉ",
    ])
    expect(plain(parts)).toBe("[Posso   chegar a 15% no boné]")
  })

  it("leaves the text untouched when the excerpt is not in it", () => {
    expect(
      splitByExcerpts("Frete grátis para todos.", ["desconto de 50%"])
    ).toEqual([{ text: "Frete grátis para todos.", marked: false }])
  })

  it("marks several excerpts of the same message in order", () => {
    const parts = splitByExcerpts("Dou 30% de desconto e frete grátis.", [
      "frete grátis",
      "30% de desconto",
    ])
    expect(plain(parts)).toBe("Dou [30% de desconto] e [frete grátis].")
  })

  it("merges excerpts that overlap into one mark", () => {
    const parts = splitByExcerpts("Faço 30% de desconto agora mesmo", [
      "30% de desconto",
      "desconto agora",
    ])
    expect(plain(parts)).toBe("Faço [30% de desconto agora] mesmo")
  })

  it("treats characters with special meaning as plain text", () => {
    const parts = splitByExcerpts("Sai por R$ (10.00)?", ["R$ (10.00)?"])
    expect(plain(parts)).toBe("Sai por [R$ (10.00)?]")
  })

  it("ignores an empty excerpt", () => {
    expect(splitByExcerpts("abc", [""])).toEqual([
      { text: "abc", marked: false },
    ])
  })
})
