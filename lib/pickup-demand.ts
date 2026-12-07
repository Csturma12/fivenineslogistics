export type PickupDemandFeed = {
  days: string[]
  origins: { city: string; state: string; counts: number[] }[]
}

export function readPickupDemand(raw: unknown): PickupDemandFeed | null {
  if (!raw || typeof raw !== "object") return null
  const { days, origins } = raw as Record<string, unknown>
  if (!Array.isArray(days) || days.length !== 7 || !Array.isArray(origins)) return null
  if (typeof days[0] !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(days[0])) return null
  const first = Date.parse(days[0] + "T00:00:00Z")
  if (!Number.isFinite(first) || days.some((day, i) =>
    day !== new Date(first + i * 86_400_000).toISOString().slice(0, 10))) return null

  const rows: PickupDemandFeed["origins"] = []
  const seen = new Set<string>()
  for (const row of origins) {
    if (!row || typeof row !== "object") return null
    const { city, state, counts } = row
    if (typeof city !== "string" || typeof state !== "string" || (state !== "" && !/^[A-Z]{2}$/.test(state))) return null
    if (!Array.isArray(counts) || counts.length !== days.length ||
      counts.some(count => !Number.isSafeInteger(count) || count < 0)) return null
    const key = JSON.stringify([city.toUpperCase(), state])
    if (seen.has(key)) return null
    seen.add(key)
    rows.push({ city, state, counts })
  }
  return { days, origins: rows }
}
