import { freightFeedResponse, shortLivedFreightFeed } from "@/lib/short-lived-freight-feed"
import { readEmptyTrucks } from "@/lib/public-empty-trucks"

const loadEmptyTrucks = shortLivedFreightFeed(async () => {
  const base = process.env.FREIGHT_DASHBOARD_URL
  const key = process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
  if (base && key) {
    try {
      const response = await fetch(new URL("/rest/v1/rpc/five_nines_empty_trucks", base), {
        headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(10000),
      })
      if (response.ok) {
        const trucks = readEmptyTrucks(await response.json())
        if (trucks) {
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
  return freightFeedResponse(await loadEmptyTrucks(), "Truck availability unavailable")
}
