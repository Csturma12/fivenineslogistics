"use client"

import { useEffect, useRef, useState } from "react"
import useSWR from "swr"
import type { CustomerFile } from "@/lib/customer-shipment-documents"
import type { PortalShipment } from "@/lib/portal-shipments"
import { uploadDocument } from "@/lib/portal-upload-client"

export type ShipmentAction = "Documents" | "Track load" | "View invoice"

async function listFiles(url: string): Promise<CustomerFile[]> {
  const res = await fetch(url, { cache: "no-store" })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error || "Unable to load documents.")
  return body.files
}

export function CustomerShipmentDialog({ shipment, action, close }: {
  shipment: PortalShipment; action: ShipmentAction; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const tracking = action === "Track load"
  const invoice = action === "View invoice"
  const { data, error, mutate } = useSWR(tracking ? null : "/api/portal/shipments/files?shipment=" + shipment.id, listFiles)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState("")
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const files = data?.filter(file => file.kind === (invoice ? "invoice" : "document"))
  const trackingLink = shipment.tracking && /^https:\/\//i.test(shipment.tracking) ? shipment.tracking : null

  return <dialog ref={dialog} aria-labelledby="shipment-action-title" onCancel={close}
    className="fixed inset-0 m-auto max-h-[85vh] w-[min(92vw,32rem)] overflow-auto rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-black/50">
    <div className="flex items-baseline justify-between gap-4">
      <h2 id="shipment-action-title" className="text-lg font-semibold">{action} · {shipment.loadNumber}</h2>
      <button type="button" onClick={close} className="text-sm underline">Close</button>
    </div>
    <p className="mt-1 text-sm text-slate-600">{shipment.origin} → {shipment.destination}</p>
    {tracking ? <div className="mt-4 space-y-2 text-sm">
      <p>Status: {shipment.status}</p>
      {shipment.location && <p>Last location: {shipment.location}</p>}
      {shipment.locationUpdatedAt && <p>Last reported: {new Date(shipment.locationUpdatedAt).toLocaleString()}</p>}
      {trackingLink ? <a href={trackingLink} target="_blank" rel="noreferrer" className="underline">Open tracking link</a>
        : shipment.tracking && <p>{shipment.tracking}</p>}
      {!shipment.location && !shipment.tracking && <p>No location update has been reported for this load yet.</p>}
    </div> : <div className="mt-4 space-y-4 text-sm">
      {invoice && <p>TAI will continue to send invoices as usual.</p>}
      {error ? <p role="alert">{error.message}</p> : !files ? <p role="status">Loading files…</p> :
        files.length ? <ul className="space-y-2">{files.map(file =>
          <li key={file.href}><a href={file.href} target="_blank" rel="noreferrer" className="text-blue-800 underline">{file.name}</a></li>)}</ul>
        : <p>{invoice ? "No customer invoice is available for this load yet." : "No documents are available for this load yet."}</p>}
      {!invoice && <form className="space-y-2" onSubmit={async e => {
        e.preventDefault()
        const form = e.currentTarget
        const body = new FormData(form)
        body.set("kind", "other")
        body.set("load", shipment.id)
        setUploading(true)
        setMessage("")
        try {
          await uploadDocument(body)
          form.reset()
          setMessage("Document added to this load.")
          await mutate()
        } catch (err) {
          setMessage(err instanceof Error ? err.message : "Could not add document.")
        } finally { setUploading(false) }
      }}>
        <label className="block">Add a document (PDF, JPG or PNG, up to 15 MB)
          <input type="file" required name="file" accept=".pdf,.jpg,.jpeg,.png" className="mt-2 block w-full" />
        </label>
        <button type="submit" disabled={uploading} className="rounded bg-slate-900 px-3 py-2 text-white">
          {uploading ? "Uploading…" : "Upload document"}
        </button>
        {message && <p role="status">{message}</p>}
      </form>}
    </div>}
  </dialog>
}
