import { createAdminClient } from "@/lib/supabase/admin"
import { DOCUMENT_BUCKET, PortalProblem, uuid } from "@/lib/portal-contract"
import { failure, portalIdentity, requireProfile, result } from "@/lib/portal-service"
import { customerShipment } from "@/lib/portal-shipments"
import { customerFileKind, type CustomerFile } from "@/lib/customer-shipment-documents"
import { allowPortalTaiRead } from "@/lib/portal-tai-read-limit"

export const dynamic = "force-dynamic"
const privateHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" }

export async function GET(request: Request) {
  try {
    const { user } = await portalIdentity()
    const params = new URL(request.url).searchParams
    const profile = await requireProfile(user.id, "customer")
    const shipment = await customerShipment(profile, params.get("shipment") || "")
    const db = createAdminClient()
    const base = `/api/portal/shipments/files?shipment=${shipment.id}`
    const attachments: { documentId: number; type: string; name: string }[] =
      Array.isArray(shipment.tai_attachments) ? shipment.tai_attachments : []

    if (params.has("tai")) {
      const attachment = attachments.find(a => Number.isSafeInteger(a?.documentId) &&
        String(a.documentId) === params.get("tai") && customerFileKind(a.type))
      if (!attachment) throw new PortalProblem("Document not found.", 404)
      const key = process.env.TAI_API_KEY?.trim()
      if (!key) throw new PortalProblem("TAI document access is unavailable.", 503)
      if (!allowPortalTaiRead(user.id)) throw new PortalProblem("Please wait a minute before opening another TAI file.", 429)
      const taiBase = process.env.TAI_BASE_URL || "https://primaryfreightllc.taicloud.net"
      const url = new URL("/PublicApi/Shipping/v2/Shipments/" + encodeURIComponent(shipment.shipment_id), taiBase)
      const response = await fetch(url, { headers: { "x-api-key": key, Accept: "application/json" },
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12000) })
      if (!response.ok) throw new PortalProblem("TAI could not open the document. Please try again.", 502)
      const detail = await response.json()
      if (String(detail.customer?.name || "").trim().toUpperCase() !== shipment.customer_name.trim().toUpperCase())
        throw new PortalProblem("Document not found.", 404)
      const files: { documentId: number; attachmentType: string; attachmentUrl?: string }[] = detail.attachments ?? []
      const file = files.find(f => f.documentId === attachment.documentId &&
        customerFileKind(f.attachmentType) === customerFileKind(attachment.type))
      if (!file?.attachmentUrl)
        throw new PortalProblem("This document is unavailable in TAI.", 404)
      const download = new URL(file.attachmentUrl)
      if (download.protocol !== "https:" || download.origin !== url.origin || download.username || download.password)
        throw new PortalProblem("This document link is unavailable.", 502)
      return new Response(null, { status: 303, headers: { ...privateHeaders, Location: download.href } })
    }

    if (params.has("pod")) {
      const doc = result(await db.from("fn_load_documents").select("path").eq("id", uuid(params.get("pod")))
        .eq("load_number", shipment.shipment_id).eq("kind", "pod").maybeSingle())
      if (!doc) throw new PortalProblem("Document not found.", 404)
      const signed = result(await db.storage.from(DOCUMENT_BUCKET).createSignedUrl(doc.path, 60))
      return new Response(null, { status: 303, headers: { ...privateHeaders, Location: signed!.signedUrl } })
    }

    const [uploads, pods] = await Promise.all([
      db.from("fn_documents").select("id,name").eq("user_id", user.id)
        .like("path", `${user.id}/shipment-${shipment.id}-%/%`).order("created_at"),
      db.from("fn_load_documents").select("id,name").eq("load_number", shipment.shipment_id)
        .eq("kind", "pod").order("created_at"),
    ])
    const files: CustomerFile[] = []
    for (const file of attachments) {
      const kind = customerFileKind(file?.type)
      if (kind && Number.isSafeInteger(file.documentId))
        files.push({ name: file.name || file.type, kind, href: base + "&tai=" + file.documentId })
    }
    for (const doc of result(uploads) ?? [])
      files.push({ name: doc.name, kind: "document", href: "/api/portal/documents?id=" + doc.id })
    for (const doc of result(pods) ?? [])
      files.push({ name: doc.name, kind: "document", href: base + "&pod=" + doc.id })
    return Response.json({ files }, { headers: privateHeaders })
  } catch (error) {
    return failure(error)
  }
}
