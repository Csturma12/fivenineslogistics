import "server-only"
import { allowPortalTaiRead } from "@/lib/portal-tai-read-limit"
import type { PortalShipment } from "@/lib/portal-shipments"

const TRACKING_HOSTS = ["macropoint-lite.com", "macropoint.com"]
const CACHE_TTL_MS = 10 * 60_000
const CACHE_LIMIT = 2000
const LIST_LOOKUP_LIMIT = 30
const LIST_CONCURRENCY = 5

const cache = new Map<string, { url: string | null; expiresAt: number }>()

export function trustedTrackingUrl(value: unknown) {
  if (typeof value !== "string") return null
  try {
    const url = new URL(value.trim())
    const host = url.hostname.toLowerCase()
    if (url.protocol !== "https:") return null
    return TRACKING_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed)) ? url.toString() : null
  } catch {
    return null
  }
}

function cached(loadNumber: string) {
  const entry = cache.get(loadNumber)
  if (!entry) return undefined
  if (entry.expiresAt <= Date.now()) {
    cache.delete(loadNumber)
    return undefined
  }
  return entry.url
}

function remember(loadNumber: string, url: string | null) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
  cache.set(loadNumber, { url, expiresAt: Date.now() + CACHE_TTL_MS })
}

/** Public MacroPoint link TAI stores as the "Third Party Tracking Link Public" reference. */
export async function publicTrackingLink(loadNumber: string, userId: string, timeoutMs = 8000) {
  const hit = cached(loadNumber)
  if (hit !== undefined) return hit
  const key = process.env.TAI_API_KEY?.trim()
  if (!key || !allowPortalTaiRead(userId)) return null
  try {
    const url = new URL("/PublicApi/Shipping/v2/Shipments/" + encodeURIComponent(loadNumber),
      process.env.TAI_BASE_URL || "https://primaryfreightllc.taicloud.net")
    const response = await fetch(url, { headers: { "x-api-key": key, Accept: "application/json" },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(timeoutMs) })
    if (response.status === 404) {
      remember(loadNumber, null)
      return null
    }
    if (!response.ok) return null
    const data = await response.json()
    const refs: { referenceType?: unknown; value?: unknown }[] = Array.isArray(data?.shipmentReferenceNumbers)
      ? data.shipmentReferenceNumbers : []
    const ref = refs.find((r) => typeof r?.referenceType === "string" &&
      r.referenceType.trim().toLowerCase() === "third party tracking link public")
    const link = trustedTrackingUrl(ref?.value)
    remember(loadNumber, link)
    return link
  } catch {
    return null
  }
}

/** Adds MacroPoint links to rows the caller is already authorized to see. */
export async function attachLiveTracking(shipments: PortalShipment[], userId: string) {
  const rows = shipments
    .filter((s) => /^\d{1,18}$/.test(s.loadNumber) && s.stage !== "cancelled")
    .slice(0, LIST_LOOKUP_LIMIT)
  let next = 0
  const worker = async () => {
    while (next < rows.length) {
      const row = rows[next++]
      row.liveTrackingUrl = await publicTrackingLink(row.loadNumber, userId, 5000)
    }
  }
  await Promise.all(Array.from({ length: Math.min(LIST_CONCURRENCY, rows.length) }, worker))
  return shipments
}
