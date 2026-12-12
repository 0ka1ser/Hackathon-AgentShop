import { createSqliteTestRunRepository } from "@/lib/db/sqlite-test-run-repository"
import type { TestRunRepository } from "@/lib/db/test-run-repository"

let repository: TestRunRepository | undefined

/** Opened on first use so `next build` never touches the database. */
export function getTestRunRepository(): TestRunRepository {
  return (repository ??= createSqliteTestRunRepository(
    process.env.DATABASE_FILE ?? "data/agenttest.db"
  ))
}
