import type { PortalShipment } from "./portal-shipments"

// Fictional loads for the owner test view and the local preview. No real
// customer, carrier, load number or rate appears here.
const base = {
  customer: null, location: null, locationUpdatedAt: null, tracking: null, trackingUrl: null,
  equipment: "Flatbed", weight: 42000, uploads: { pod: 0, invoice: 0 },
}
const file = (id: string, n: number, kind: "invoice" | "pod" | "bol", name: string) =>
  ({ kind, name, href: `#sample-${id}-${n}` })

export function sampleShipments(role: "customer" | "carrier"): PortalShipment[] {
  const customer = role === "customer"
  const rows: PortalShipment[] = [
    { ...base, id: "s1", loadNumber: "SAMPLE-1001", stage: "in_transit", status: "Dispatched", carrier: "Sample Carrier LLC",
      pickup: "2026-12-04", delivery: "2026-12-05", origin: "Houston, TX", destination: "Dallas, TX", po: "PO-4471",
      podOnFile: false, amount: customer ? 1850 : 1500, files: customer ? [file("s1", 1, "bol", "BOL.pdf")] : [] },
    { ...base, id: "s2", loadNumber: "SAMPLE-1002", stage: "delivered", status: "Delivered", carrier: "Sample Carrier LLC",
      pickup: "2026-12-01", delivery: "2026-12-02", origin: "Baton Rouge, LA", destination: "Houston, TX", po: "PO-4460",
      podOnFile: true, amount: customer ? 1200 : 950, uploads: { pod: 1, invoice: 0 },
      files: customer ? [file("s2", 1, "invoice", "Invoice.pdf"), file("s2", 2, "pod", "Signed POD.pdf")] : [] },
    { ...base, id: "s3", loadNumber: "SAMPLE-1003", stage: "covered", status: "Committed", carrier: "Sample Carrier LLC",
      pickup: "2026-12-09", delivery: "2026-12-10", origin: "Savannah, GA", destination: "Atlanta, GA", po: "PO-4502",
      podOnFile: false, amount: null, files: [] },
  ]
  return rows
}
