import { freightFeedResponse, shortLivedFreightFeed } from "@/lib/short-lived-freight-feed"
import { readLaneBoard } from "@/lib/lane-board"
import { lanePositions } from "@/lib/freight-city"

const loadLaneBoard = shortLivedFreightFeed(async () => {
  const base = process.env.FREIGHT_DASHBOARD_URL
  const key = process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
  if (base && key) {
    try {
      const response = await fetch(new URL("/rest/v1/rpc/five_nines_lane_board", base), {
        headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(10000),
      })
      if (response.ok) {
        const board = readLaneBoard(await response.json())
        if (board) {
          return { ...board, positions: lanePositions(board.lanes) }
        }
      }
    } catch {
      console.error("Lane board unavailable")
    }
  }
  return null
})

export async function GET(request: Request) {
  if (new URL(request.url).search) return new Response(null, { status: 400 })
  return freightFeedResponse(await loadLaneBoard(), "Lane board unavailable")
}
