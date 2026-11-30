import { shortLivedFreightFeed } from "@/lib/short-lived-freight-feed"
import { freightCity } from "@/lib/freight-city"
import type { City } from "@/lib/freight-lanes"

function publicTruck(row: unknown, positions: Map<string, City["position"]>) {
  if (typeof row !== "object" || row === null) return null
  const { city, state, deliveryDate, equipment, status } = row as Record<string, unknown>
  if (typeof city !== "string" || !city.trim() || typeof state !== "string" || !/^[A-Z]{2}$/.test(state)
    || typeof deliveryDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)
    || (equipment !== null && typeof equipment !== "string") || (status !== "Booked" && status !== "In transit")) {
    return null
  }
  const day = new Date(deliveryDate + "T00:00:00Z")
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== deliveryDate) return null
  const label = `${city}, ${state}`
  if (!positions.has(label)) positions.set(label, freightCity(city, state).position)
  return { city, state, deliveryDate, equipment, status, position: positions.get(label) }
}

const loadEmptyTrucks = shortLivedFreightFeed(async () => {
  const base = process.env.FREIGHT_DASHBOARD_URL
  const key = process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
  if (base && key) {
    try {
      const response = await fetch(new URL("/rest/v1/rpc/five_nines_empty_trucks", base), {
        headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(10000),
      })
      if (response.ok) {
        const rows: unknown = await response.json()
        const positions = new Map<string, City["position"]>()
        const trucks = Array.isArray(rows) ? rows.map(row => publicTruck(row, positions)) : null
        if (trucks && !trucks.includes(null)) {
          return trucks
        }
      }
      console.error("Empty truck feed returned an unexpected response", response.status)
    } catch (error) {
      console.error("Empty truck feed failed", error instanceof Error ? error.name : "Unknown error")
    }
  }
  return null
})

export async function GET(request: Request) {
  if (new URL(request.url).search) return new Response(null, { status: 400 })
  const data = await loadEmptyTrucks()
  return Response.json(data ?? { error: "Truck availability unavailable" }, {
    status: data === null ? 503 : 200, headers: { "Cache-Control": "no-store" },
  })
}
