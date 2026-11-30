import assert from "node:assert/strict"
import { test } from "node:test"
import { freightFeedResponse, shortLivedFreightFeed } from "../lib/short-lived-freight-feed"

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
