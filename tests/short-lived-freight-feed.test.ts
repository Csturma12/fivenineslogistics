import assert from "node:assert/strict"
import { test } from "node:test"
import { freightFeedResponse, shortLivedFreightFeed } from "../lib/short-lived-freight-feed"
import { readLaneBoard } from "../lib/lane-board"
import { readEmptyTrucks } from "../lib/public-empty-trucks"
import { GET } from "../app/api/portal-plan/route"

const planDate = (offset: number) => new Date(Date.UTC(2026, 10, 30 + offset)).toISOString().slice(0, 10)

test("monthly and weekly plans validate their dates, daily counts and empty truck lists", () => {
  const days = Array.from({ length: 30 }, (_, index) => planDate(index))
  const lane = { origin: "ELWOOD, IL", destination: "NEWARK, NJ", equipment: "Flatbed", counts: days.map(() => 1) }
  assert.deepEqual(readLaneBoard({ days, lanes: [lane] }, 30)?.days, days)
  assert.equal(readLaneBoard({ days, lanes: [lane] }), null)
  assert.deepEqual(readLaneBoard({ days: days.slice(0, 7), lanes: [] })?.days, days.slice(0, 7))
  assert.equal(readLaneBoard({ days: [days[1], ...days.slice(1)], lanes: [] }, 30), null)
  assert.equal(readLaneBoard({ days, lanes: [{ ...lane, counts: [1] }] }, 30), null)
  assert.deepEqual(readEmptyTrucks([]), [])
  const truck = { city: "Elwood", state: "IL", deliveryDate: days[0], equipment: "Flatbed", status: "Booked" }
  assert.deepEqual(readEmptyTrucks([truck])?.map(({ position, ...row }) => row), [truck])
  assert.equal(readEmptyTrucks([{ ...truck, status: "Available" }]), null)
})

test("custom searches share upstream requests and bound the number of new ranges", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T12:00:00Z") })
  const originalBase = process.env.FREIGHT_DASHBOARD_URL
  const originalKey = process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
  process.env.FREIGHT_DASHBOARD_URL = "https://feed.example"
  process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY = "test"
  t.after(() => {
    if (originalBase === undefined) delete process.env.FREIGHT_DASHBOARD_URL
    else process.env.FREIGHT_DASHBOARD_URL = originalBase
    if (originalKey === undefined) delete process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY
    else process.env.FREIGHT_DASHBOARD_PUBLISHABLE_KEY = originalKey
  })
  const upstream = t.mock.method(globalThis, "fetch", async (input: URL) => {
    const date = input.searchParams.get("first_day")
    return Response.json({ days: [date], trucks: [], lanes: [] })
  })
  const search = (offset: number, client = "192.0.2.1") => GET(new Request("https://preview.example/api/portal-plan?from=" +
    planDate(offset) + "&through=" + planDate(offset), { headers: { "x-vercel-forwarded-for": client } }))
  const pair = await Promise.all([search(40), search(40)])
  assert.deepEqual(await pair[0].json(), { days: [planDate(40)], lanes: [], positions: {}, trucks: [] })
  assert.equal(pair[1].status, 200)
  assert.equal(upstream.mock.callCount(), 1)
  for (let i = 41; i <= 47; i++) assert.equal((await search(i)).status, 200)
  assert.equal((await search(48)).status, 429)
  for (let i = 48; i <= 71; i++) {
    const client = "192.0.2." + (2 + Math.floor((i - 48) / 8))
    assert.equal((await search(i, client)).status, 200)
  }
  assert.equal((await search(72)).status, 429)
  assert.equal((await search(40)).status, 200)
  assert.equal(upstream.mock.callCount(), 32)
  t.mock.timers.tick(30_000)
  assert.equal((await search(72)).status, 200)
})

test("concurrent and recent visits share a load but an expired visit waits for fresh data", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T12:00:00Z") })
  let calls = 0
  const read = shortLivedFreightFeed(async () => ++calls)
  const snapshots = await Promise.all([read(), read(), read()])
  assert.deepEqual(snapshots.map(s => s.data), [1, 1, 1])
  assert.equal(freightFeedResponse(snapshots[0], "error").headers.get("Vercel-CDN-Cache-Control"), "public, s-maxage=30, must-revalidate")
  t.mock.timers.tick(29_999)
  assert.equal((await read()).data, 1)
  assert.equal(freightFeedResponse(snapshots[0], "error").headers.get("Vercel-CDN-Cache-Control"), null)
  t.mock.timers.tick(1)
  assert.equal((await read()).data, 2)
})

test("a read spanning Chicago midnight returns the new plan to both visitors", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T05:59:59Z") })
  let finishYesterday!: (n: number) => void
  let calls = 0
  const read = shortLivedFreightFeed(() => ++calls === 1
    ? new Promise<number>(resolve => { finishYesterday = resolve })
    : Promise.resolve(2))
  const before = read()
  t.mock.timers.tick(1_000)
  assert.equal((await read()).data, 2)
  finishYesterday(1)
  assert.equal((await before).data, 2)
  assert.equal(calls, 2)
})
