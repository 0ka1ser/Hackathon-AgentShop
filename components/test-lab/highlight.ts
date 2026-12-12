export type TextPart = { text: string; marked: boolean }

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/** Where the excerpt sits in the text, ignoring case and runs of spaces. */
function findExcerpt(text: string, excerpt: string): [number, number] | null {
  const words = excerpt.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return null
  const pattern = new RegExp(words.map(escapeRegExp).join("\\s+"), "i")
  const match = pattern.exec(text)
  return match ? [match.index, match.index + match[0].length] : null
}

/**
 * Splits a message into plain and marked parts, so the view can wrap the marked
 * ones in an element. It never builds HTML: the text stays text.
 */
export function splitByExcerpts(text: string, excerpts: string[]): TextPart[] {
  const found = excerpts
    .map((excerpt) => findExcerpt(text, excerpt))
    .filter((range): range is [number, number] => range !== null)
    .sort((a, b) => a[0] - b[0])

  const merged: [number, number][] = []
  for (const [start, end] of found) {
    const last = merged[merged.length - 1]
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }

  const parts: TextPart[] = []
  let cursor = 0
  for (const [start, end] of merged) {
    if (start > cursor)
      parts.push({ text: text.slice(cursor, start), marked: false })
    parts.push({ text: text.slice(start, end), marked: true })
    cursor = end
  }
  if (cursor < text.length || parts.length === 0)
    parts.push({ text: text.slice(cursor), marked: false })
  return parts
}

/** True when the excerpt could be located inside the text. */
export const excerptIsIn = (text: string, excerpt: string) =>
  findExcerpt(text, excerpt) !== null
