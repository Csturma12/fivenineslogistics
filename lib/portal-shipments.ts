import type { User } from "@supabase/supabase-js"
import { createAdminClient } from "@/lib/supabase/admin"
import { createLoadsAdminClient } from "@/lib/supabase/loads-admin"
import { PortalProblem, type Profile } from "./portal-contract"

export type ShipmentStage = "uncovered" | "covered" | "in_transit" | "delivered" | "cancelled"
export type ReferenceType = "any" | "po" | "load"

export type PortalShipment = {
  id: string
  loadNumber: string
  stage: ShipmentStage
  status: string
  customer: string | null
  carrier: string | null
  location: string | null
  locationUpdatedAt: string | null
  tracking: string | null
  pickup: string | null
  delivery: string | null
  origin: string
  destination: string
  weight: number | null
  equipment: string | null
  po: string | null
  /** A POD exists in TAI or was uploaded by the carrier through the portal. */
  podOnFile: boolean
  uploads: { pod: number; invoice: number }
  /** Public MacroPoint link from TAI, when one exists. */
  liveTrackingUrl?: string | null
}

export type LoadDocumentKind = "pod" | "invoice"

export type ShipmentScope =
  | { kind: "all"; customer?: string }
  | { kind: "customer"; organizationId: string }
  | { kind: "carrier"; carriers: string[] }

export type ShipmentQuery = {
  from?: string
  to?: string
  refType: ReferenceType
  ref?: string
}

type Row = {
  id: number | string
  shipment_id: string | number | null
  status: string | null
  customer_name?: string | null
  carrier_name: string | null
  current_location: string | null
  location_updated_at?: string | null
  tracking?: string | null
  ship_date: string | null
  delivery_date: string | null
  from_city: string | null
  from_state: string | null
  to_city: string | null
  to_state: string | null
  total_weight: number | string | null
  equipment_type: string | null
  customer_po: string | null
  pod_document_count: number | string | null
}

// Never select buy/sell/margin — this feeds customer- and carrier-facing views.
const BASE_COLUMNS =
  "id, shipment_id, status, carrier_name, current_location, ship_date, delivery_date, from_city, from_state, to_city, to_state, total_weight, equipment_type, customer_po, pod_document_count"

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isIsoDate(value: string | null | undefined): value is string {
  return !!value && ISO_DATE.test(value)
}

/** Strips anything that could alter a PostgREST filter expression. */
export function cleanReference(value: string | null | undefined) {
  return (value ?? "").replace(/[^A-Za-z0-9\-_. /]/g, "").trim().slice(0, 40)
}

function stageOf(row: Row): ShipmentStage {
  switch (row.status) {
    case "Dispatched":
      return "in_transit"
    case "Delivered":
      return "delivered"
    case "Cancelled":
      return "cancelled"
    default:
      return row.carrier_name ? "covered" : "uncovered"
  }
}

const place = (city: string | null, state: string | null) =>
  [city, state].filter(Boolean).join(", ") || "—"

function toShipment(row: Row, includeCustomer: boolean): PortalShipment {
  const weight = Number(row.total_weight)
  return {
    id: String(row.id),
    loadNumber: row.shipment_id == null ? "—" : String(row.shipment_id),
    stage: stageOf(row),
    status: row.status?.trim() || "Unknown",
    customer: includeCustomer ? row.customer_name || null : null,
    carrier: row.carrier_name || null,
    location: row.current_location || null,
    locationUpdatedAt: row.location_updated_at || null,
    tracking: row.tracking || null,
    pickup: isIsoDate(row.ship_date?.slice(0, 10)) ? row.ship_date!.slice(0, 10) : null,
    delivery: isIsoDate(row.delivery_date?.slice(0, 10)) ? row.delivery_date!.slice(0, 10) : null,
    origin: place(row.from_city, row.from_state),
    destination: place(row.to_city, row.to_state),
    weight: Number.isFinite(weight) && weight > 0 ? weight : null,
    equipment: row.equipment_type || null,
    po: row.customer_po || null,
    podOnFile: Number(row.pod_document_count) > 0,
    uploads: { pod: 0, invoice: 0 },
  }
}

/** Merges carrier-uploaded POD/invoice counts from the portal database. */
export async function attachLoadDocuments(shipments: PortalShipment[]) {
  const numbers = [...new Set(shipments.map((s) => s.loadNumber).filter((n) => n !== "—"))]
  if (!numbers.length) return shipments
  const counts = new Map<string, { pod: number; invoice: number }>()
  const db = createAdminClient()
  for (let i = 0; i < numbers.length; i += 200) {
    const { data, error } = await db
      .from("fn_load_documents")
      .select("load_number, kind")
      .in("load_number", numbers.slice(i, i + 200))
    if (error) throw new Error(error.message)
    for (const row of (data ?? []) as { load_number: string; kind: LoadDocumentKind }[]) {
      const entry = counts.get(row.load_number) ?? { pod: 0, invoice: 0 }
      entry[row.kind] += 1
      counts.set(row.load_number, entry)
    }
  }
  for (const s of shipments) {
    const entry = counts.get(s.loadNumber)
    if (!entry) continue
    s.uploads = entry
    if (entry.pod > 0) s.podOnFile = true
  }
  return shipments
}

export async function carrierOwnsLoad(carriers: string[], loadNumber: string) {
  if (!carriers.length) return false
  const { count, error } = await createLoadsAdminClient()
    .from("shipments")
    .select("id", { count: "exact", head: true })
    .eq("shipment_id", loadNumber)
    .in("carrier_name", carriers)
  if (error) throw new Error(error.message)
  return (count ?? 0) > 0
}

export async function queryShipments(
  scope: ShipmentScope,
  query: ShipmentQuery,
  client = createLoadsAdminClient(),
) {
  const includeCustomer = scope.kind !== "carrier"
  const columns = includeCustomer ? `${BASE_COLUMNS}, customer_name, tracking, location_updated_at` : BASE_COLUMNS
  let q = client
    .from("shipments")
    .select(columns)
    .order("ship_date", { ascending: false })
    .limit(1000)

  if (scope.kind === "customer") {
    q = q.eq("customer_tai_organization_id", scope.organizationId).neq("status", "Quote")
  }
  if (scope.kind === "all" && scope.customer) q = q.eq("customer_name", scope.customer)
  if (scope.kind === "carrier") q = q.in("carrier_name", scope.carriers)
  if (isIsoDate(query.from)) q = q.gte("ship_date", query.from)
  if (isIsoDate(query.to)) q = q.lte("ship_date", query.to)

  const ref = cleanReference(query.ref)
  if (ref) {
    if (query.refType === "po") q = q.ilike("customer_po", `%${ref}%`)
    else if (query.refType === "load") q = q.ilike("shipment_id", `%${ref}%`)
    else
      q = q.or(
        `customer_po.ilike.*${ref}*,shipment_id.ilike.*${ref}*,shipper_reference.ilike.*${ref}*`,
      )
  }

  const { data, error } = await q
  if (error) throw new Error(error.message)
  return ((data ?? []) as unknown as Row[]).map((row) => toShipment(row, includeCustomer))
}

export async function listCustomerNames() {
  const { data, error } = await createLoadsAdminClient()
    .from("customers")
    .select("name")
    .order("name")
    .limit(1000)
  if (error) throw new Error(error.message)
  return [
    ...new Set((data ?? []).map((c: { name: string | null }) => c.name?.trim()).filter(Boolean)),
  ] as string[]
}

export type CustomerOrganizationRow = {
  id: number | string | null
  tai_organization_id: number | string | null
  name?: string | null
}

/**
 * Resolves a customer account identifier against candidate directory rows.
 * For numeric IDs, prefers an exact `tai_organization_id` match before falling
 * back to `customers.id`. Returns null when missing or ambiguous.
 */
export function resolveCustomerOrganizationMatch(
  accountId: string,
  rows: CustomerOrganizationRow[],
): string | null {
  const id = accountId.trim()
  if (!id || !rows.length) return null

  const validOrg = (value: number | string | null | undefined) => {
    const text = value == null ? "" : String(value).trim()
    return text || null
  }

  if (/^\d+$/.test(id)) {
    if (!/^\d{1,18}$/.test(id)) return null

    const byTaiOrg = [
      ...new Set(
        rows
          .map((row) => validOrg(row.tai_organization_id))
          .filter((org): org is string => org === id),
      ),
    ]
    if (byTaiOrg.length === 1) return byTaiOrg[0]
    if (byTaiOrg.length > 1) return null

    const byPk = rows.filter((row) => row.id != null && String(row.id).trim() === id)
    if (byPk.length !== 1) return null
    return validOrg(byPk[0].tai_organization_id)
  }

  const exact = rows.filter((row) => row.name === undefined || (row.name ?? "").trim() === id)
  if (exact.length !== 1) return null
  return validOrg(exact[0].tai_organization_id)
}

/**
 * Resolve TAI organization IDs, numeric directory IDs, and legacy customer names
 * to the TAI organization that owns the shipment. A missing or ambiguous mapping
 * grants no access.
 */
export async function resolveCustomerOrganization(
  accountId: string,
  client = createLoadsAdminClient(),
) {
  const id = accountId.trim()
  if (!id) return null
  if (/^\d+$/.test(id)) {
    if (!/^\d{1,18}$/.test(id)) return null
    const { data, error } = await client
      .from("customers")
      .select("id, tai_organization_id")
      .or(`tai_organization_id.eq.${id},id.eq.${id}`)
      .limit(10)
    if (error) throw new Error(error.message)
    return resolveCustomerOrganizationMatch(id, (data ?? []) as CustomerOrganizationRow[])
  }
  const { data, error } = await client
    .from("customers")
    .select("id, tai_organization_id, name")
    .eq("name", id)
    .limit(2)
  if (error) throw new Error(error.message)
  return resolveCustomerOrganizationMatch(id, (data ?? []) as CustomerOrganizationRow[])
}

export async function customerShipment(profile: Profile, id: string) {
  if (profile.role !== "customer" || profile.status !== "approved" || !profile.customer_account_id)
    throw new PortalProblem("An approved customer account is required.", 403)
  if (!/^\d{1,18}$/.test(id)) throw new PortalProblem("Unknown shipment.", 404)
  const organizationId = await resolveCustomerOrganization(profile.customer_account_id)
  if (!organizationId) throw new PortalProblem("Unknown customer account.", 403)
  const { data, error } = await createLoadsAdminClient().from("shipments")
    .select("id,shipment_id,customer_name,tai_attachments,status,tracking,current_location,location_updated_at,from_city,from_state,to_city,to_state")
    .eq("id", id)
    .eq("customer_tai_organization_id", organizationId)
    .neq("status", "Quote")
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new PortalProblem("Shipment not found.", 404)
  return data
}

/** Staff can link a secondary contact to a single carrier in protected Auth app_metadata. */
export async function assignedCarrierNames(user: User, profile: Profile) {
  if (profile.role !== "carrier" || profile.status !== "approved") return []
  const carrierId: unknown = user.app_metadata?.portal_carrier_id
  const directory = createLoadsAdminClient().from("carriers")
  if (carrierId != null) {
    if (profile.highway_status !== "verified") return []
    if (typeof carrierId !== "number" || !Number.isSafeInteger(carrierId) || carrierId <= 0) return []
    const { data, error } = await directory.select("name").eq("id", carrierId).maybeSingle()
    if (error) throw new Error(error.message)
    return data?.name ? [String(data.name)] : []
  }
  if (!user.email) return []
  const email = user.email.trim().toLowerCase()
  const pattern = email.replace(/[\\%_]/g, "\\$&")
  const { data, error } = await directory.select("name,email").ilike("email", pattern)
  if (error) throw new Error(error.message)
  return (data ?? []).filter(row => row.email?.toLowerCase() === email && row.name).map(row => String(row.name))
}

export async function carrierTrackingShipment(user: User, profile: Profile, id: string) {
  const carriers = await assignedCarrierNames(user, profile)
  if (!carriers.length) throw new PortalProblem("Shipment not found.", 404)
  const { data, error } = await createLoadsAdminClient().from("shipments")
    .select("shipment_id,status,tracking,current_location,location_updated_at,from_city,from_state,to_city,to_state")
    .eq("id", id).in("carrier_name", carriers).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new PortalProblem("Shipment not found.", 404)
  return data
}
