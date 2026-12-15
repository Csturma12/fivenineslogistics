"use client"

import { useEffect, useRef, useState } from "react"
import useSWR from "swr"
import { CheckCircle2, CircleAlert, ExternalLink, FileText, Loader2, Receipt, Upload, X } from "lucide-react"
import type { CustomerFile } from "@/lib/customer-shipment-documents"
import type { PortalShipment } from "@/lib/portal-shipments"
import { uploadDocument } from "@/lib/portal-upload-client"

export type ShipmentAction = "Documents" | "View invoice"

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
  const invoice = action === "View invoice"
  const { data, error, mutate } = useSWR("/api/portal/shipments/files?shipment=" + shipment.id, listFiles)
  const [uploading, setUploading] = useState(false)
  const [status, setStatus] = useState<{ text: string; ok: boolean } | null>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const files = data?.filter(file => file.kind === (invoice ? "invoice" : "document"))

  return (
    <dialog
      ref={dialog}
      aria-labelledby="shipment-action-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
      className="fixed inset-0 m-auto max-h-[88vh] w-[min(94vw,34rem)] overflow-hidden rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60"
    >
      <div className="flex max-h-[88vh] flex-col">
        <header className="flex items-start justify-between gap-4 bg-[#12345a] px-6 py-4 text-white">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white">
              {invoice ? <Receipt className="size-4" aria-hidden="true" /> : <FileText className="size-4" aria-hidden="true" />}
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-blue-200">
                Load {shipment.loadNumber}
              </p>
              <h2 id="shipment-action-title" className="mt-0.5 text-lg font-semibold leading-snug">
                {invoice ? "Customer invoice" : "Shipment documents"}
              </h2>
              <p className="mt-0.5 text-xs text-blue-100/85">
                {shipment.origin} → {shipment.destination}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close dialog"
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-blue-100 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="space-y-5 overflow-y-auto p-6 text-sm">
          {invoice && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-5 text-slate-600">
              Invoices will also continue to be emailed to your billing contact as usual.
            </p>
          )}

          {error ? (
            <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-rose-800">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{error.message}</p>
            </div>
          ) : !files ? (
            <p role="status" className="flex items-center gap-2 py-4 text-slate-500">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Loading files…
            </p>
          ) : files.length ? (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {files.map(file => (
                <li key={file.href} className="flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-slate-50">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[#12345a]">
                      {file.kind === "invoice" ? (
                        <Receipt className="size-4" aria-hidden="true" />
                      ) : (
                        <FileText className="size-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">{file.name}</span>
                      <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-slate-600">
                        {file.kind === "invoice" ? "Invoice" : "Document"}
                      </span>
                    </div>
                  </div>
                  <a
                    href={file.href}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-[#1768b2] transition hover:bg-blue-50"
                  >
                    Open
                    <ExternalLink className="size-3" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-slate-600">
              {invoice
                ? "No customer invoice is available for this load yet."
                : "No documents are available for this load yet."}
            </p>
          )}

          {!invoice && (
            <form
              className="space-y-3.5 rounded-lg border border-slate-200 bg-slate-50/70 p-4"
              onSubmit={async e => {
                e.preventDefault()
                const form = e.currentTarget
                const body = new FormData(form)
                body.set("load", shipment.id)
                setUploading(true)
                setStatus(null)
                try {
                  await uploadDocument(body)
                  form.reset()
                  setStatus({ text: "Document added to this load.", ok: true })
                  await mutate()
                } catch (err) {
                  setStatus({
                    text: err instanceof Error ? err.message : "Could not add document.",
                    ok: false,
                  })
                } finally {
                  setUploading(false)
                }
              }}
            >
              <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#12345a]">
                Attach shipping document
              </p>
              <label className="block text-xs font-medium text-slate-700">
                Document type
                <select
                  name="kind"
                  defaultValue="bol"
                  disabled={uploading}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1768b2] focus:outline-2 focus:outline-[#1768b2]/30"
                >
                  <option value="bol">Bill of lading (BOL)</option>
                  <option value="po">Purchase order (PO)</option>
                  <option value="packing_list">Packing list</option>
                  <option value="other">Other document</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-700">
                File (PDF, JPG or PNG, up to 15 MB)
                <input
                  type="file"
                  required
                  disabled={uploading}
                  name="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#eaf3fc] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#12345a] hover:file:bg-[#dcebfb]"
                />
              </label>
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#12345a] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#174e83] disabled:cursor-wait disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="size-4" aria-hidden="true" />
                )}
                {uploading ? "Uploading…" : "Upload document"}
              </button>
              {status ? (
                <div
                  role={status.ok ? "status" : "alert"}
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs font-medium ${
                    status.ok
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {status.ok ? (
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{status.text}</span>
                </div>
              ) : null}
            </form>
          )}
        </div>
      </div>
    </dialog>
  )
}
