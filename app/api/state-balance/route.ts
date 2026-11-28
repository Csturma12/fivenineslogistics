import { readStateBalance } from "@/lib/state-balance"

export async function GET(request: Request) {
  if (process.env.VERCEL_ENV !== "preview" && process.env.NODE_ENV !== "development") {
    return new Response(null, { status: 404 })
  }
  if (new URL(request.url).search) return new Response(null, { status: 400 })
  const base = process.env.FREIGHT_DASHBOARD_URL
  const key = process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
  if (base && key) {
    try {
      const response = await fetch(new URL("/rest/v1/rpc/five_nines_state_balance", base), {
        headers: { apikey: key }, next: { revalidate: 30 }, signal: AbortSignal.timeout(10000),
      })
      if (response.ok) {
        const balance = readStateBalance(await response.json())
        if (balance) return Response.json(balance, { headers: { "Cache-Control": "public, max-age=0, s-maxage=30" } })
      }
      console.error("State balance feed returned an unexpected response", response.status)
    } catch (error) {
      console.error("State balance feed failed", error instanceof Error ? error.name : "Unknown error")
    }
  }
  return Response.json({ error: "State balance unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } })
}
