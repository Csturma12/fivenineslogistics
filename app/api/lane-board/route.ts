import { shortLivedFreightFeed } from "@/lib/short-lived-freight-feed"
import { readLaneBoard } from "@/lib/lane-board"
import { freightCity } from "@/lib/freight-city"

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
          const places = new Set(board.lanes.flatMap(lane => [lane.origin, lane.destination]))
          const positions = Object.fromEntries(Array.from(places, label => {
            const parts = /^(.*), ([A-Z]{2})$/.exec(label)
            return [label, parts ? freightCity(parts[1], parts[2]).position : null]
          }))
          return { ...board, positions }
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
  const data = await loadLaneBoard()
  return Response.json(data ?? { error: "Lane board unavailable" }, {
    status: data === null ? 503 : 200, headers: { "Cache-Control": "no-store" },
  })
}
