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

const MACROPOINT_HOST = /(^|\.)macropoint(-lite)?\.com$/i

function httpsUrl(value: string): URL | null {
  try {
    const url = new URL(value.replace(/[),.;]+$/, ""))
    return url.protocol === "https:" && !url.username && !url.password ? url : null
  } catch {
    return null
  }
}

/**
 * The live tracking link for a load, or null when there is none. TAI starts a
 * MacroPoint session per load; the link reaches the load's tracking field from
 * TAI, and older loads carry it in a dispatch note. Only a link is ever
 * returned, never the note around it, and nothing is guessed.
 */
export function trackingLinkFor(tracking: unknown, notes: unknown): string | null {
  const field = typeof tracking === "string" ? tracking.trim() : ""
  if (field && !/\s/.test(field)) {
    const url = httpsUrl(field)
    if (url) return url.toString()
  }
  if (typeof notes !== "string") return null
  let found: string | null = null
  for (const match of notes.matchAll(/https:\/\/[^\s<>"']+/g)) {
    const url = httpsUrl(match[0])
    if (url && MACROPOINT_HOST.test(url.hostname)) found = url.toString()
  }
  return found
}
