import Link from "next/link"
import { notFound } from "next/navigation"
import { PortalSignIn } from "@/components/portal/portal-access"
import { PortalProblem } from "@/lib/portal-contract"
import { portalIdentity, requireProfile } from "@/lib/portal-service"
import { customerShipment } from "@/lib/portal-shipments"
import { allowPortalTaiRead } from "@/lib/portal-tai-read-limit"

export const dynamic = "force-dynamic"
export const metadata = { title: "Load tracking | Five Nines Logistics", robots: { index: false, follow: false } }

async function driverTrackingStatus(loadNumber: string, userId: string) {
  const unavailable = "TAI tracking is temporarily unavailable."
  const key = process.env.TAI_API_KEY?.trim()
  if (!key) return unavailable
  if (!allowPortalTaiRead(userId)) return "Please wait a minute before checking TAI tracking again."
  try {
    const url = new URL("/PublicApi/DriverTracking/v2/" + encodeURIComponent(loadNumber),
      process.env.TAI_BASE_URL || "https://primaryfreightllc.taicloud.net")
    const response = await fetch(url, { headers: { "x-api-key": key, Accept: "application/json" },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000) })
    if (response.status === 404) return "TAI has no driver-tracking session for this load yet."
    if (!response.ok) return unavailable
    const data = await response.json()
    const labels: Record<string, string> = { Active: "Active", Completed: "Completed", Canceled: "Canceled", UpdateNow: "Update requested" }
    const status = Object.hasOwn(labels, data?.generalStatus) ? labels[data.generalStatus] : null
    return status ? "TAI driver tracking: " + status : "TAI has a driver-tracking session for this load."
  } catch {
    return unavailable
  }
}

export default async function CustomerTrackingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d{1,18}$/.test(id)) notFound()
  let shipment
  let userId: string
  try {
    const { user } = await portalIdentity()
    userId = user.id
    shipment = await customerShipment(await requireProfile(user.id, "customer"), id)
  } catch (error) {
    if (error instanceof PortalProblem && error.status === 401)
      return <main className="mx-auto max-w-xl px-5 py-12"><PortalSignIn role="customer" trackingId={id} /></main>
    if (error instanceof PortalProblem && [403, 404].includes(error.status)) notFound()
    throw error
  }
  const providerUrl = /^https:\/\//i.test(shipment.tracking || "") ? shipment.tracking : null
  const driverStatus = providerUrl ? null : await driverTrackingStatus(String(shipment.shipment_id), userId)
  const location = shipment.current_location?.trim()
  return <main className="mx-auto max-w-2xl px-5 py-12">
    <Link className="text-sm text-blue-800 underline" href="/portal/customer">Back to customer portal</Link>
    <h1 className="mt-6 text-3xl font-semibold">Tracking · Load {shipment.shipment_id}</h1>
    <p className="mt-2 text-slate-600">{[shipment.from_city, shipment.from_state].filter(Boolean).join(", ")} → {[shipment.to_city, shipment.to_state].filter(Boolean).join(", ")}</p>
    <section className="mt-6 space-y-3 rounded-lg border border-slate-200 p-5">
      <p>Shipment status: <strong>{shipment.status || "Unknown"}</strong></p>
      <p>{location ? "Last reported location: " + location : "No location update has been reported yet."}</p>
      {location && shipment.location_updated_at && <p>Location updated: {new Date(shipment.location_updated_at).toLocaleString("en-US", { timeZone: "America/Chicago", timeZoneName: "short" })}</p>}
      {providerUrl ? <a href={providerUrl} target="_blank" rel="noreferrer" className="text-blue-800 underline">Open carrier tracking</a>
        : shipment.tracking && <p>{shipment.tracking}</p>}
      {driverStatus && <p>{driverStatus}</p>}
    </section>
  </main>
}
