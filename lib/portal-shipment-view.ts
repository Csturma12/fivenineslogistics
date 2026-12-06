// Pure rules for what a portal viewer may see. No database or server-only
// imports, so the tests can exercise them directly.

export type PortalFile = { name: string; kind: "invoice" | "pod" | "bol"; href: string }
export type MoneyColumn = "sell" | "buy"

export type MoneyScope =
  | { kind: "all"; role?: "customer" | "carrier" }
  | { kind: "customer" }
  | { kind: "carrier" }

/**
 * Which rate a scope may read. A customer login only ever selects the customer
 * rate and a carrier login only ever selects the carrier pay, so the other
 * figure is never fetched, let alone sent.
 */
export function moneyColumnFor(scope: MoneyScope): MoneyColumn {
  if (scope.kind === "customer") return "sell"
  if (scope.kind === "carrier") return "buy"
  return scope.role === "carrier" ? "buy" : "sell"
}

function hubKind(type: unknown): PortalFile["kind"] | null {
  switch (String(type ?? "").trim().toLowerCase()) {
    case "invoice":
    case "customer invoice":
      return "invoice"
    case "pod":
    case "proof of delivery":
      return "pod"
    case "bol":
    case "bill of lading":
      return "bol"
    default:
      return null
  }
}

/** Invoice, POD and BOL links for one shipment. Carrier paperwork (rate cons, carrier bills) is left out by type. */
export function customerHubFiles(rowId: string, attachments: unknown): PortalFile[] {
  let list: unknown = attachments
  if (typeof list === "string") {
    try { list = JSON.parse(list) } catch { return [] }
  }
  if (!Array.isArray(list)) return []
  const files: PortalFile[] = []
  for (const item of list as { documentId?: unknown; type?: unknown; name?: unknown }[]) {
    const kind = hubKind(item?.type)
    if (!kind || !Number.isSafeInteger(item.documentId)) continue
    files.push({
      kind,
      name: String(item.name || item.type || kind).slice(0, 120),
      href: `/api/portal/shipments/files?shipment=${encodeURIComponent(rowId)}&tai=${item.documentId}`,
    })
  }
  return files
}


// Customers the owner asked to keep out of every screen. Matches the
// dashboard's shared/hidden-customers.ts default.
const HIDDEN_PORTAL_CUSTOMERS = ["QUALITY SAUSAGE"]
export const HIDDEN_CUSTOMER_PATTERNS = HIDDEN_PORTAL_CUSTOMERS.map((name) => `%${name}%`)

export function isHiddenPortalCustomer(name: unknown): boolean {
  const padded = ` ${String(name ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim()} `
  return HIDDEN_PORTAL_CUSTOMERS.some((hidden) => padded.includes(` ${hidden} `))
}
