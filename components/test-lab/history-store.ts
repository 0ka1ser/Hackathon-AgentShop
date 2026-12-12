import { historyRecordSchema, type HistoryRecord } from "./history-record"

/**
 * Where the history lives. The screens only know this interface, so the browser storage
 * below can be swapped for the backend by writing one more implementation of it and
 * passing that to `<TestLab history={...} />`. Nothing in the UI changes.
 */
export interface HistoryStore {
  /** Where the records are kept, so the screen can say it. */
  readonly location: "browser" | "server"
  load(): Promise<HistoryLoad>
  /** Adds one finished test. A record that is already stored is not added twice. */
  save(record: HistoryRecord): Promise<SaveResult>
}

export type HistoryLoad = {
  records: HistoryRecord[]
  /** Stored entries that were unreadable or invalid and were left out. */
  skipped: number
  /** Why nothing could be read at all, when that is the case. */
  error: "unavailable" | "corrupt" | null
}

export type SaveResult =
  { ok: true } | { ok: false; reason: "not-allowed" | "quota" | "unavailable" }

export const HISTORY_STORAGE_KEY = "agenttest-labs:history:v1"
/** Oldest records leave first. Keeps the stored size far from the browser limit. */
export const MAX_STORED_RECORDS = 50

function parseStored(raw: string | null): HistoryLoad {
  if (raw === null) return { records: [], skipped: 0, error: null }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { records: [], skipped: 0, error: "corrupt" }
  }
  if (!Array.isArray(data)) return { records: [], skipped: 0, error: "corrupt" }

  const records: HistoryRecord[] = []
  const seen = new Set<string>()
  let skipped = 0
  for (const entry of data) {
    const parsed = historyRecordSchema.safeParse(entry)
    // A record that repeats an id is a duplicate, not a second test.
    if (!parsed.success || seen.has(parsed.data.id)) {
      skipped += 1
      continue
    }
    seen.add(parsed.data.id)
    records.push(parsed.data)
  }
  return { records, skipped, error: null }
}

const isQuotaError = (error: unknown) =>
  error instanceof DOMException &&
  (error.name === "QuotaExceededError" ||
    error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    error.code === 22 ||
    error.code === 1014)

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    // Some browsers throw only when the property is read, e.g. with storage blocked.
    return null
  }
}

/**
 * The temporary store: this browser's localStorage. It holds simulated tests only. Real
 * data is never written here, because the team has not defined a policy for keeping
 * customer data in the browser. See docs/frontend.md.
 */
export function createLocalHistoryStore(): HistoryStore {
  return {
    location: "browser",

    async load() {
      const local = storage()
      if (!local) return { records: [], skipped: 0, error: "unavailable" }
      try {
        return parseStored(local.getItem(HISTORY_STORAGE_KEY))
      } catch {
        return { records: [], skipped: 0, error: "unavailable" }
      }
    },

    async save(record) {
      if (record.source !== "simulated")
        return { ok: false, reason: "not-allowed" }
      const local = storage()
      if (!local) return { ok: false, reason: "unavailable" }
      try {
        // Read again right before writing: another tab may have saved in the meantime.
        const current = parseStored(local.getItem(HISTORY_STORAGE_KEY)).records
        if (current.some((stored) => stored.id === record.id))
          return { ok: true }
        const next = [...current, record]
          .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt))
          .slice(-MAX_STORED_RECORDS)
        local.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next))
        return { ok: true }
      } catch (error) {
        return {
          ok: false,
          reason: isQuotaError(error) ? "quota" : "unavailable",
        }
      }
    },
  }
}

/** A store that keeps everything in memory. For tests, and a stand-in while there is no storage. */
export function createMemoryHistoryStore(
  initial: HistoryRecord[] = []
): HistoryStore & { records: HistoryRecord[] } {
  const records = [...initial]
  return {
    location: "browser",
    records,
    async load() {
      return { records: [...records], skipped: 0, error: null }
    },
    async save(record) {
      if (!records.some((stored) => stored.id === record.id))
        records.push(record)
      return { ok: true }
    },
  }
}
