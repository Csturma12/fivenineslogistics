import assert from "node:assert/strict";
import test from "node:test";
import { readStateBalance } from "../lib/state-balance";

const row = { state: "KY", leaving: 19, arriving: 0 };
const feed = { from: "2026-11-28", through: "2026-12-04", states: [row] };

test("publishes only the reporting window and state counts", () => {
  assert.deepEqual(readStateBalance({ ...feed, internal: true, states: [{ ...row, customer: "fixture" }] }), feed);
  const empty = { ...feed, states: [] };
  assert.deepEqual(readStateBalance(empty), empty);
});

test("rejects malformed dates, impossible dates, and reversed windows", () => {
  assert.equal(readStateBalance({ ...feed, from: "11/28/2026" }), null);
  assert.equal(readStateBalance({ ...feed, through: "2026-1-5" }), null);
  assert.equal(readStateBalance({ ...feed, from: "2026-02-29" }), null);
  assert.equal(readStateBalance({ ...feed, through: "2026-11-27" }), null);
});

test("rejects malformed rows and invalid counts in either direction", () => {
  assert.equal(readStateBalance({ ...feed, states: [row, row] }), null);
  for (const invalid of [null, { ...row, state: "Kentucky" }, { ...row, leaving: -1 },
    { ...row, arriving: 2.5 }, { ...row, arriving: "2" }]) {
    assert.equal(readStateBalance({ ...feed, states: [row, invalid] }), null);
  }
});
