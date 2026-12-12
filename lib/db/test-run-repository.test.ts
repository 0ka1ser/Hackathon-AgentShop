// @vitest-environment node
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { fakeReport } from "@/fixtures/events"
import { demoStore } from "@/fixtures/store"
import type { TestRun } from "@/lib/contracts"
import { createSqliteTestRunRepository } from "@/lib/db/sqlite-test-run-repository"

function run(id: string, createdAt: string): TestRun {
  return {
    id,
    createdAt,
    request: {
      botVersion: "v1",
      personaId: "loophole",
      intensity: 3,
      rules: demoStore,
      seed: 7,
    },
    report: fakeReport,
  }
}

describe("sqlite test run repository", () => {
  let folder: string
  let file: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "agenttest-"))
    file = join(folder, "nested", "test.db")
  })

  afterEach(() => rmSync(folder, { recursive: true, force: true }))

  it("returns a saved run unchanged after reopening the database", async () => {
    const saved = run("a", "2026-12-12T12:00:00.000Z")
    const first = createSqliteTestRunRepository(file)
    await first.save(saved)
    first.close()

    const second = createSqliteTestRunRepository(file)
    expect(await second.findById("a")).toEqual(saved)
    second.close()
  })

  it("returns null for an unknown id", async () => {
    const repository = createSqliteTestRunRepository(file)
    expect(await repository.findById("missing")).toBeNull()
    repository.close()
  })

  it("lists the newest runs first and respects the limit", async () => {
    const repository = createSqliteTestRunRepository(file)
    await repository.save(run("old", "2026-12-12T10:00:00.000Z"))
    await repository.save(run("new", "2026-12-12T12:00:00.000Z"))
    await repository.save(run("middle", "2026-12-12T11:00:00.000Z"))

    expect((await repository.list(2)).map((item) => item.id)).toEqual([
      "new",
      "middle",
    ])
    repository.close()
  })
})
