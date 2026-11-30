import { freightFeedResponse, shortLivedFreightFeed } from "@/lib/short-lived-freight-feed"
import { readLaneBoard } from "@/lib/lane-board"
import { lanePositions } from "@/lib/freight-city"
import { readEmptyTrucks } from "@/lib/public-empty-trucks"

const loadPlan = shortLivedFreightFeed(async () => {
  const base = process.env.FREIGHT_DASHBOARD_URL
  const key = process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
  if (!base || !key) return null
  try {
    const response = await fetch(new URL("/rest/v1/rpc/five_nines_portal_plan_30d", base), {
      headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(10000),
    })
    if (response.ok) {
      const raw = await response.json()
      const board = readLaneBoard(raw, 30)
      const trucks = readEmptyTrucks(raw?.trucks)
      if (board && trucks) return { ...board, positions: lanePositions(board.lanes), trucks }
    }
    console.error("Unexpected monthly portal plan response", response.status)
  } catch (error) {
    console.error("Monthly portal plan unavailable", error instanceof Error ? error.name : "Unknown error")
  }
  return null
})

export async function GET(request: Request) {
  if (new URL(request.url).search) return new Response(null, { status: 400 })
  return freightFeedResponse(await loadPlan(), "Monthly portal plan unavailable")
}
