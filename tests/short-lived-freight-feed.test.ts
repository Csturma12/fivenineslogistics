import assert from "node:assert/strict"
import { test } from "node:test"
import { shortLivedFreightFeed } from "../lib/short-lived-freight-feed"

test("concurrent and recent visits share a load but an expired visit waits for fresh data", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-30T12:00:00Z") })
  let calls = 0
  const read = shortLivedFreightFeed(async () => ++calls)
  assert.deepEqual(await Promise.all([read(), read(), read()]), [1, 1, 1])
  t.mock.timers.tick(2_999)
  assert.equal(await read(), 1)
  t.mock.timers.tick(1)
  assert.equal(await read(), 2)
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
  assert.equal(await read(), 2)
  finishYesterday(1)
  assert.equal(await before, 2)
  assert.equal(calls, 2)
})
