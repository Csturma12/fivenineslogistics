import { freightFeedResponse, shortLivedFreightFeed } from "@/lib/short-lived-freight-feed"
import { readLaneBoard } from "@/lib/lane-board"
import { lanePositions } from "@/lib/freight-city"
import { readEmptyTrucks } from "@/lib/public-empty-trucks"
import { planRangeDays } from "@/lib/portal-load-window"
import { centralToday } from "@/lib/portal-contract"

async function loadPlan(range?: { from: string; through: string; days: number }) {
  const base = process.env.FREIGHT_DASHBOARD_URL
  const key = process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
  if (!base || !key) return null
  try {
    const url = new URL(range ? "/rest/v1/rpc/five_nines_portal_plan_range" : "/rest/v1/rpc/five_nines_portal_plan_30d", base)
    if (range) {
      url.searchParams.set("first_day", range.from)
      url.searchParams.set("last_day", range.through)
    }
    const response = await fetch(url, {
      headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(10000),
    })
    if (response.ok) {
      const raw = await response.json()
      const board = readLaneBoard(raw, range?.days ?? 30)
      const trucks = readEmptyTrucks(raw?.trucks)
      if (board && trucks && board.days[0] === (range?.from ?? centralToday())) {
        return { ...board, positions: lanePositions(board.lanes), trucks }
      }
    }
    console.error("Unexpected monthly portal plan response", response.status)
  } catch (error) {
    console.error("Monthly portal plan unavailable", error instanceof Error ? error.name : "Unknown error")
  }
  return null
}

const defaultPlan = shortLivedFreightFeed(() => loadPlan())
// Bound both memory and distinct upstream searches per instance. Existing
// ranges can still be served when the window's new-search budget is spent.
const recentRanges = new Map<string, ReturnType<typeof loadPlan>>()
const searchesByClient = new Map<string, number>()
let rangesExpireAt = 0

export async function GET(request: Request) {
  const { search, searchParams } = new URL(request.url)
  if (!search) return freightFeedResponse(await defaultPlan(), "Monthly portal plan unavailable")
  const from = searchParams.get("from") ?? "", through = searchParams.get("through") ?? ""
  let days: number
  try {
    if (searchParams.size !== 2) throw new Error()
    days = planRangeDays(from, through)
  } catch {
    return Response.json({ error: "Invalid planning dates" }, { status: 400 })
  }
  const now = Date.now()
  if (now >= rangesExpireAt) {
    recentRanges.clear()
    searchesByClient.clear()
    rangesExpireAt = now - now % 30_000 + 30_000
  }
  const expiresAt = rangesExpireAt
  const key = from + "/" + through
  let plan = recentRanges.get(key)
  if (!plan) {
    const client = request.headers.get("x-vercel-forwarded-for") || "local"
    const searches = searchesByClient.get(client) ?? 0
    if (searches >= 8 || recentRanges.size >= 32) {
      return Response.json({ error: "Please retry your date search shortly." }, { status: 429,
        headers: { "Retry-After": String(Math.ceil((expiresAt - now) / 1000)), "Cache-Control": "no-store" } })
    }
    searchesByClient.set(client, searches + 1)
    plan = loadPlan({ from, through, days })
    recentRanges.set(key, plan)
  }
  return freightFeedResponse({ data: await plan, expiresAt }, "Portal plan unavailable")
}
