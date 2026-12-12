import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach } from "vitest"

afterEach(() => cleanup())

// jsdom has no ResizeObserver, which the responsive charts need. They measure nothing here.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

// Tests share one jsdom window. The history lives in localStorage, so each test starts empty.
afterEach(() => {
  if (typeof window !== "undefined") window.localStorage?.clear()
})
