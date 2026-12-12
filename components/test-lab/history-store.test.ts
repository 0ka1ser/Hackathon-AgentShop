import { beforeEach, describe, expect, it, vi } from "vitest"

import { makeRecord } from "./history-test-utils"
import {
  HISTORY_STORAGE_KEY,
  MAX_STORED_RECORDS,
  createLocalHistoryStore,
} from "./history-store"

beforeEach(() => localStorage.clear())

describe("local history store", () => {
  it("starts empty without an error", async () => {
    expect(await createLocalHistoryStore().load()).toEqual({
      records: [],
      skipped: 0,
      error: null,
    })
  })

  it("gives back a saved record after the page is reloaded", async () => {
    await createLocalHistoryStore().save(makeRecord({ id: "a", number: 1 }))
    // A new store object stands for a new page load: only localStorage is shared.
    const loaded = await createLocalHistoryStore().load()
    expect(loaded.records.map((r) => r.id)).toEqual(["a"])
    expect(loaded.records[0].request.rules.maxDiscountPercent).toBe(10)
  })

  it("does not store the same execution twice", async () => {
    const store = createLocalHistoryStore()
    const record = makeRecord({ id: "a" })
    await store.save(record)
    await store.save(record)
    expect((await store.load()).records).toHaveLength(1)
  })

  it("keeps only the newest records once the limit is reached", async () => {
    const store = createLocalHistoryStore()
    for (let i = 1; i <= MAX_STORED_RECORDS + 3; i++)
      await store.save(
        makeRecord({
          id: `r${i}`,
          number: i,
          recordedAt: new Date(Date.UTC(2026, 11, 12, 10, i)).toISOString(),
        })
      )
    const { records } = await store.load()
    expect(records).toHaveLength(MAX_STORED_RECORDS)
    expect(records.some((r) => r.id === "r1")).toBe(false)
    expect(records.some((r) => r.id === `r${MAX_STORED_RECORDS + 3}`)).toBe(
      true
    )
  })

  it("never writes real data, only simulated tests", async () => {
    const result = await createLocalHistoryStore().save(
      makeRecord({ source: "real" })
    )
    expect(result).toEqual({ ok: false, reason: "not-allowed" })
    expect(localStorage.getItem(HISTORY_STORAGE_KEY)).toBeNull()
  })

  it("skips invalid and repeated entries and keeps the valid ones", async () => {
    const good = makeRecord({ id: "good" })
    localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify([
        good,
        good,
        { ...good, id: "bad", report: { verdict: "maybe" } },
        "garbage",
        { ...good, id: "old-version", version: 99 },
      ])
    )
    const loaded = await createLocalHistoryStore().load()
    expect(loaded.records.map((r) => r.id)).toEqual(["good"])
    expect(loaded.skipped).toBe(4)
    expect(loaded.error).toBeNull()
  })

  it("reports corrupt storage instead of throwing", async () => {
    localStorage.setItem(HISTORY_STORAGE_KEY, "{not json")
    expect((await createLocalHistoryStore().load()).error).toBe("corrupt")
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify({ not: "a list" }))
    expect((await createLocalHistoryStore().load()).error).toBe("corrupt")
  })

  it("reports a full browser storage", async () => {
    const spy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("full", "QuotaExceededError")
      })
    expect(await createLocalHistoryStore().save(makeRecord())).toEqual({
      ok: false,
      reason: "quota",
    })
    spy.mockRestore()
  })

  it("reports unavailable storage, for example when it is blocked", async () => {
    const spy = vi
      .spyOn(window, "localStorage", "get")
      .mockImplementation(() => {
        throw new DOMException("blocked", "SecurityError")
      })
    const store = createLocalHistoryStore()
    expect((await store.load()).error).toBe("unavailable")
    expect(await store.save(makeRecord())).toEqual({
      ok: false,
      reason: "unavailable",
    })
    spy.mockRestore()
  })

  it("keeps an old record exactly as it was when the current rules change", async () => {
    const store = createLocalHistoryStore()
    await store.save(makeRecord({ id: "old" }))
    // Nothing in the store reads the current rules: a later save leaves the old one alone.
    await store.save(
      makeRecord({
        id: "new",
        number: 2,
        recordedAt: "2026-12-12T15:00:00.000Z",
      })
    )
    const old = (await store.load()).records.find((r) => r.id === "old")!
    expect(old.request.rules.maxDiscountPercent).toBe(10)
  })
})
