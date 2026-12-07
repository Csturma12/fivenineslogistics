type StateBalanceRow = { state: string; leaving: number; arriving: number }
export type StateBalance = { from: string; through: string; states: StateBalanceRow[] }

function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const day = new Date(value + "T00:00:00Z")
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
}

export function readStateBalance(value: unknown): StateBalance | null {
  if (!value || typeof value !== "object") return null
  const { from, through, states } = value as Record<string, unknown>
  if (!isDay(from) || !isDay(through) || from > through || !Array.isArray(states)) return null
  const rows: StateBalanceRow[] = []
  const seen = new Set<string>()
  for (const row of states) {
    if (!row || typeof row !== "object") return null
    const { state, leaving, arriving } = row
    if (typeof state !== "string" || !/^[A-Z]{2}$/.test(state) || !isCount(leaving) || !isCount(arriving)) return null
    if (seen.has(state)) return null
    seen.add(state)
    rows.push({ state, leaving, arriving })
  }
  return { from, through, states: rows }
}
