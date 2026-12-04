// TAI includes carrier billing and internal paperwork alongside shipper files.
// Use document types assigned by TAI, never a filename match.
export function customerFileKind(type: unknown): "invoice" | "document" | null {
  switch (String(type ?? "").trim().toLowerCase()) {
    case "invoice":
    case "customer invoice":
      return "invoice"
    case "bol":
    case "bill of lading":
    case "pod":
    case "proof of delivery":
    case "packing list":
      return "document"
    default:
      return null
  }
}

export type CustomerFile = { name: string; href: string; kind: "invoice" | "document" }
