import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { DatabaseSync } from "node:sqlite"

import { testRunSchema, type TestRun } from "@/lib/contracts"
import type { TestRunRepository } from "@/lib/db/test-run-repository"

type Row = { data: string }

const parse = (row: Row): TestRun => testRunSchema.parse(JSON.parse(row.data))

/** Each run is stored as one JSON document: nothing queries inside a report. */
export function createSqliteTestRunRepository(
  file: string
): TestRunRepository & { close(): void } {
  mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS test_runs (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      data TEXT NOT NULL
    );
  `)

  return {
    async save(run) {
      db.prepare(
        "INSERT INTO test_runs (id, created_at, data) VALUES (?, ?, ?)"
      ).run(run.id, run.createdAt, JSON.stringify(run))
    },
    async findById(id) {
      const row = db
        .prepare("SELECT data FROM test_runs WHERE id = ?")
        .get(id) as Row | undefined
      return row ? parse(row) : null
    },
    async list(limit = 20) {
      const rows = db
        .prepare("SELECT data FROM test_runs ORDER BY created_at DESC LIMIT ?")
        .all(limit) as Row[]
      return rows.map(parse)
    },
    close() {
      db.close()
    },
  }
}
