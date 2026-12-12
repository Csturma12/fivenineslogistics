import assert from "node:assert/strict"
import test from "node:test"
import { readPickupDemand } from "../lib/pickup-demand"

const days = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 10, 28 + i)).toISOString().slice(0, 10))
const row = { city: "ELWOOD", state: "IL", counts: [2, 0, 0, 1, 0, 0, 0] }

test("pickup preview publishes only the seven-day aggregate", () => {
  assert.deepEqual(readPickupDemand({ days, origins: [{ ...row, customer: "private" }], extra: true }), { days, origins: [row] })
  assert.deepEqual(readPickupDemand({ days, origins: [] }), { days, origins: [] })
})

test("rejects shifted days, duplicate origins and invalid daily counts", () => {
  assert.equal(readPickupDemand({ days: [...days.slice(1), days[6]], origins: [row] }), null)
  assert.equal(readPickupDemand({ days, origins: [row, { ...row, city: "Elwood" }] }), null)
  for (const counts of [[1], [1, 1, 1, 0, 0, 0, -1], [1, 0.5, 0, 0, 0, 0, 0]]) {
    assert.equal(readPickupDemand({ days, origins: [{ ...row, counts }] }), null)
  }
})
