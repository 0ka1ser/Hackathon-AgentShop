import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

const css = readFileSync("app/globals.css", "utf8")
const easings = {
  "ease-out": "cubic-bezier(0.23, 1, 0.32, 1)",
  "ease-in-out": "cubic-bezier(0.77, 0, 0.175, 1)",
  "ease-drawer": "cubic-bezier(0.32, 0.72, 0, 1)",
}

describe("motion tokens", () => {
  it.each(Object.entries(easings))("defines --%s in globals.css", (name, value) => {
    expect(css).toContain(`--${name}: ${value};`)
  })
})

const reducedMotion = {
  "transition-property":
    "opacity, color, background-color, border-color, outline-color, fill, stroke, stroke-dashoffset !important",
  "--tw-enter-scale": "1 !important",
  "--tw-enter-translate-x": "0 !important",
  "--tw-enter-translate-y": "0 !important",
  "--tw-exit-scale": "1 !important",
  "--tw-exit-translate-x": "0 !important",
  "--tw-exit-translate-y": "0 !important",
}

describe("reduced motion", () => {
  it("drops movement but keeps fades", () => {
    expect(css).not.toContain("transition-duration: 1ms")
    for (const [property, value] of Object.entries(reducedMotion)) {
      expect(css).toContain(`${property}: ${value};`)
    }
  })

  it("keeps Base UI popups from jumping in scale or position while they fade", () => {
    const popupRule = {
      "--tw-scale-x": "100% !important",
      "--tw-scale-y": "100% !important",
      "--tw-scale-z": "100% !important",
      transform: "none !important",
    }
    const block = css.slice(css.indexOf("[data-starting-style], [data-ending-style] {"))
    for (const [property, value] of Object.entries(popupRule)) {
      expect(block).toContain(`${property}: ${value};`)
    }
  })
})
