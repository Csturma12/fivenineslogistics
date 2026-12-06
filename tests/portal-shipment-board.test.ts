import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SWRConfig } from "swr";
import { ShipmentBoard } from "../components/portal/shipment-board";
import type { PortalShipment } from "../lib/portal-shipments";

const shipment: PortalShipment = {
  id: "42", loadNumber: "132600001", stage: "delivered", status: "Delivered", customer: null,
  carrier: "ACME TRUCKING", location: null, locationUpdatedAt: null, tracking: null, trackingUrl: null,
  pickup: "2026-12-01", delivery: "2026-12-02", origin: "Houston, TX", destination: "Dallas, TX",
  weight: 42000, equipment: "Flatbed", po: "PO-77", podOnFile: true, uploads: { pod: 0, invoice: 0 },
  amount: 1850,
  files: [
    { kind: "invoice", name: "INV-1.pdf", href: "/api/portal/shipments/files?shipment=42&tai=1" },
    { kind: "pod", name: "signed.pdf", href: "/api/portal/shipments/files?shipment=42&tai=2" },
  ],
};
const noPaperwork: PortalShipment = {
  ...shipment, id: "43", loadNumber: "132600002", status: "Dispatched", stage: "in_transit", amount: null, files: [],
  trackingUrl: "https://macropoint-lite.com/Gateway.aspx?Token=sample",
};

function render(props: Parameters<typeof ShipmentBoard>[0], showCustomer: boolean) {
  const data = { shipments: [shipment, noPaperwork], showCustomer };
  // Any request key resolves to the same canned answer; no network is touched.
  const fallback = new Proxy({}, { get: () => data, has: () => true });
  return renderToStaticMarkup(createElement(SWRConfig, { value: { fallback } }, createElement(ShipmentBoard, props)));
}

test("a customer sees lane, dates, their cost, a tracking link and their paperwork, and nothing about the carrier", () => {
  const html = render({ role: "customer", staff: false }, false);
  assert.match(html, /Houston, TX → Dallas, TX/);
  assert.match(html, /Cost/);
  assert.match(html, /\$1,850\.00/);
  assert.match(html, /href="\/portal\/customer\/track\/42"/);
  assert.match(html, /Invoice for load 132600001/);
  assert.match(html, /Signed POD for load 132600001/);
  assert.doesNotMatch(html, /ACME TRUCKING|Your pay|Equipment|Weight|Upload POD/);
});

test("the documents view lists only loads that have something to download", () => {
  const html = render({ role: "customer", staff: false, view: "documents" }, false);
  assert.match(html, /132600001/);
  assert.match(html, /tai=1/);
  assert.match(html, /tai=2/);
  assert.doesNotMatch(html, /132600002/);
  assert.doesNotMatch(html, /\$1,850\.00/);
});

test("a carrier sees the lane, their pay, tracking and upload buttons, and no customer paperwork or PO", () => {
  const html = render({ role: "carrier", staff: false }, false);
  assert.match(html, /Your pay/);
  assert.match(html, /href="\/portal\/carrier\/track\/42"/);
  assert.match(html, /Upload POD/);
  assert.doesNotMatch(html, /PO-77|tai=1|Invoice for load|>Cost</);
});

test("Track load opens the load's MacroPoint link in a new tab, and the portal tracking page when there is none", () => {
  for (const role of ["customer", "carrier"] as const) {
    const html = render({ role, staff: false }, false);
    assert.match(html, /<a href="https:\/\/macropoint-lite\.com\/Gateway\.aspx\?Token=sample" target="_blank" rel="noopener noreferrer" aria-label="Track load 132600002"/);
    assert.match(html, new RegExp(`<a href="/portal/${role}/track/42" aria-label="Track load 132600001"`));
  }
});
