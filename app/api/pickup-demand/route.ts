import { readPickupDemand } from "@/lib/pickup-demand"

export async function GET(request: Request) {
  if (process.env.VERCEL_ENV !== "preview") return new Response(null, { status: 404 })
  if (new URL(request.url).search) return new Response(null, { status: 400 })
  const base = process.env.FREIGHT_DASHBOARD_URL
  const key = process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
  if (base && key) {
    try {
      const response = await fetch(new URL("/rest/v1/rpc/five_nines_pickup_demand", base), {
        headers: { apikey: key }, next: { revalidate: 30 }, signal: AbortSignal.timeout(10000),
      })
      if (response.ok) {
        const demand = readPickupDemand(await response.json())
        if (demand) return Response.json(demand, { headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } })
      }
    } catch {
      console.error("Pickup demand feed unavailable")
    }
  }
  return Response.json({ error: "Pickup demand unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } })
}
