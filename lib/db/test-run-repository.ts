import type { TestRun } from "@/lib/contracts"

/** Async on purpose: a Postgres implementation can replace SQLite without touching callers. */
export interface TestRunRepository {
  save(run: TestRun): Promise<void>
  findById(id: string): Promise<TestRun | null>
  /** Newest first. */
  list(limit?: number): Promise<TestRun[]>
}
