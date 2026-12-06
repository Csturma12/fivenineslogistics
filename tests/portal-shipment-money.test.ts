import assert from "node:assert/strict";
import test from "node:test";
import { customerHubFiles, isHiddenPortalCustomer, moneyColumnFor, trackingLinkFor } from "../lib/portal-shipment-view";

test("a customer login only ever reads the customer rate, a carrier login only the carrier pay", () => {
  assert.equal(moneyColumnFor({ kind: "customer" }), "sell");
  assert.equal(moneyColumnFor({ kind: "carrier" }), "buy");
  // Staff previews follow the portal they are looking at.
  assert.equal(moneyColumnFor({ kind: "all", role: "carrier" }), "buy");
  assert.equal(moneyColumnFor({ kind: "all", role: "customer" }), "sell");
  assert.equal(moneyColumnFor({ kind: "all" }), "sell");
});

test("the documents hub lists invoice, POD and BOL and leaves carrier paperwork out", () => {
  const files = customerHubFiles("42", [
    { documentId: 1, type: "Invoice", name: "INV-1.pdf" },
    { documentId: 2, type: "POD", name: "signed.pdf" },
    { documentId: 3, type: "Carrier Confirmation", name: "ratecon.pdf" },
    { documentId: 4, type: "Document", name: "carrier-bill.pdf" },
    { documentId: 5, type: "BOL", name: "" },
    { documentId: "6", type: "POD", name: "bad-id.pdf" },
    { type: "Invoice" },
    null,
  ]);
  assert.deepEqual(files.map((f) => [f.kind, f.name]), [["invoice", "INV-1.pdf"], ["pod", "signed.pdf"], ["bol", "BOL"]]);
  assert.equal(files[0].href, "/api/portal/shipments/files?shipment=42&tai=1");
  assert.doesNotMatch(JSON.stringify(files), /ratecon|carrier-bill/);
});

test("attachments stored as text are parsed, and junk yields no links", () => {
  assert.equal(customerHubFiles("7", JSON.stringify([{ documentId: 9, type: "pod", name: "p.pdf" }])).length, 1);
  assert.deepEqual(customerHubFiles("7", "not json"), []);
  assert.deepEqual(customerHubFiles("7", null), []);
  assert.deepEqual(customerHubFiles("7", { documentId: 1, type: "pod" }), []);
});

test("hidden customers are recognised whatever the punctuation or suffix", () => {
  assert.equal(isHiddenPortalCustomer("Quality Sausage Company, LLC"), true);
  assert.equal(isHiddenPortalCustomer("QUALITY-SAUSAGE"), true);
  assert.equal(isHiddenPortalCustomer("Quality Sausages Inc"), false);
  assert.equal(isHiddenPortalCustomer("Larkin Refractory"), false);
  assert.equal(isHiddenPortalCustomer(null), false);
});

test("Track load uses the load's MacroPoint link, and only a real https link", () => {
  const mp = "https://MacroPoint-Lite.com/Gateway.aspx?Token=00000000-0000-0000-0000-000000000000"
  // TAI's link in the tracking field.
  assert.equal(new URL(trackingLinkFor(mp, "")!).hostname, "macropoint-lite.com")
  // A carrier's own tracking page in the field is also a link.
  assert.equal(trackingLinkFor("https://tms.example.com/track/abc", null), "https://tms.example.com/track/abc")
  // "Updated ..." is the position timestamp, not a link: fall back to the note, newest link wins.
  const notes = `Driver James.\nTracking link: ${mp.replace("0000-0000-0000-000000000000", "1111-1111-1111-111111111111")}\nlater: ${mp}.`
  assert.equal(trackingLinkFor("Updated 12/6/2026, 8:08:00 AM", notes), new URL(mp).toString())
  // Links in notes that are not MacroPoint (documents, internal pages) are never used.
  assert.equal(trackingLinkFor("", "POD at https://files.example.com/pod.pdf"), null)
  // No link, http, or a link with credentials: nothing.
  assert.equal(trackingLinkFor("", ""), null)
  assert.equal(trackingLinkFor("http://macropoint-lite.com/x", null), null)
  assert.equal(trackingLinkFor("https://user:pw@macropoint-lite.com/x", null), null)
  assert.equal(trackingLinkFor("", "see https://macropoint-lite.com.evil.example/x"), null)
})
