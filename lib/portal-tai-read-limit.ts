import "server-only"

// Both document and tracking lookups use the brokerage's TAI key. Bound the
// reads and the number of retained callers in each server instance.
const reads = new Map<string, number>()
let expiresAt = 0

export function allowPortalTaiRead(userId: string) {
  const now = Date.now()
  if (now >= expiresAt) {
    reads.clear()
    expiresAt = now + 60_000
  }
  const used = reads.get(userId) ?? 0
  if (used >= 40 || (!used && reads.size >= 1024)) return false
  reads.set(userId, used + 1)
  return true
}
