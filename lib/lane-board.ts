export type LaneBoardFeed = {
  days: string[]
  lanes: { origin: string; destination: string; counts: number[]; matchDays: boolean[]; equipment: string }[]
}

export function readLaneBoard(raw: unknown, windowDays: 7 | 30 = 7): LaneBoardFeed | null {
  if (!raw || typeof raw !== "object") return null
  const { days, lanes } = raw as Record<string, unknown>
  if (!Array.isArray(days) || days.length !== windowDays || !Array.isArray(lanes)) return null
  const first = Date.parse(days[0] + "T00:00:00Z")
  if (!Number.isFinite(first) || days.some((day, i) =>
    day !== new Date(first + i * 86_400_000).toISOString().slice(0, 10))) return null
  const rows: LaneBoardFeed["lanes"] = []
  const seen = new Set<string>()
  for (const lane of lanes) {
    if (!lane || typeof lane !== "object") return null
    const { origin, destination, counts, equipment } = lane
    if (typeof origin !== "string" || typeof destination !== "string" || typeof equipment !== "string") return null
    if (!Array.isArray(counts) || counts.length !== days.length || counts.some(n => !Number.isSafeInteger(n) || n < 0)) return null
    const matchDays = lane.matchDays === undefined ? counts.map(() => false) : lane.matchDays
    if (!Array.isArray(matchDays) || matchDays.length !== days.length ||
      matchDays.some(match => typeof match !== "boolean")) return null
    const key = JSON.stringify([origin.toUpperCase(), destination.toUpperCase()])
    if (seen.has(key)) return null
    seen.add(key)
    rows.push({ origin, destination, counts, matchDays: matchDays.map((match, i) => match && counts[i] > 0), equipment })
  }
  return { days, lanes: rows }
}
