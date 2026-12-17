import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, Clock, ExternalLink, MapPin, Navigation, Radio } from "lucide-react"
import { SiteHeader } from "@/components/site-header"
import { SiteFooter } from "@/components/site-footer"
import { PortalSignIn } from "@/components/portal/portal-access"
import { Badge } from "@/components/portal/workspace-ui"
import { PortalProblem } from "@/lib/portal-contract"
import { portalIdentity, requireProfile } from "@/lib/portal-service"
import { carrierTrackingShipment, customerShipment } from "@/lib/portal-shipments"
import { allowPortalTaiRead } from "@/lib/portal-tai-read-limit"

async function driverTrackingStatus(loadNumber: string, userId: string) {
  const unavailable = "Live tracking is temporarily unavailable."
  const key = process.env.TAI_API_KEY?.trim()
  if (!key) return unavailable
  if (!allowPortalTaiRead(userId)) return "Please wait a minute before checking live tracking again."
  try {
    const url = new URL("/PublicApi/DriverTracking/v2/" + encodeURIComponent(loadNumber),
      process.env.TAI_BASE_URL || "https://primaryfreightllc.taicloud.net")
    const response = await fetch(url, { headers: { "x-api-key": key, Accept: "application/json" },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000) })
    if (response.status === 404) return "No live driver-tracking session is active for this load yet."
    if (!response.ok) return unavailable
    const data = await response.json()
    const labels: Record<string, string> = { Active: "Active", Completed: "Completed", Canceled: "Canceled", UpdateNow: "Update requested" }
    const status = Object.hasOwn(labels, data?.generalStatus) ? labels[data.generalStatus] : null
    return status ? "Live driver tracking: " + status : "A live driver-tracking session is active for this load."
  } catch {
    return unavailable
  }
}

const TRACKING_HOSTS = ["macropoint-lite.com", "macropoint.com"]

function trustedTrackingUrl(value: unknown) {
  if (typeof value !== "string") return null
  try {
    const url = new URL(value.trim())
    const host = url.hostname.toLowerCase()
    if (url.protocol !== "https:") return null
    return TRACKING_HOSTS.some((allowed) => host === allowed || host.endsWith("." + allowed)) ? url.toString() : null
  } catch {
    return null
  }
}

async function publicTrackingLink(loadNumber: string, userId: string) {
  const key = process.env.TAI_API_KEY?.trim()
  if (!key || !allowPortalTaiRead(userId)) return null
  try {
    const url = new URL("/PublicApi/Shipping/v2/Shipments/" + encodeURIComponent(loadNumber),
      process.env.TAI_BASE_URL || "https://primaryfreightllc.taicloud.net")
    const response = await fetch(url, { headers: { "x-api-key": key, Accept: "application/json" },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000) })
    if (!response.ok) return null
    const data = await response.json()
    const refs: { referenceType?: unknown; value?: unknown }[] = Array.isArray(data?.shipmentReferenceNumbers)
      ? data.shipmentReferenceNumbers : []
    const ref = refs.find((r) => typeof r?.referenceType === "string" && r.referenceType.trim().toLowerCase() === "third party tracking link public")
    return trustedTrackingUrl(ref?.value)
  } catch {
    return null
  }
}

export async function ShipmentTracking({ role, id }: { role: "customer" | "carrier"; id: string }) {
  if (!/^\d{1,18}$/.test(id)) notFound()
  let shipment
  let userId: string
  try {
    const { user } = await portalIdentity()
    userId = user.id
    const profile = await requireProfile(user.id, role)
    shipment = role === "carrier" ? await carrierTrackingShipment(user, profile, id) : await customerShipment(profile, id)
  } catch (error) {
    if (error instanceof PortalProblem && error.status === 401)
      return (
        <>
          <SiteHeader />
          <main className="border-t border-border bg-grid-technical">
            <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
              <PortalSignIn role={role} trackingId={id} />
            </div>
          </main>
          <SiteFooter />
        </>
      )
    if (error instanceof PortalProblem && [403, 404].includes(error.status)) notFound()
    throw error
  }
  const storedUrl = /^https:\/\//i.test(shipment.tracking || "") ? shipment.tracking : null
  const loadNumber = shipment.shipment_id ? String(shipment.shipment_id) : null
  const [macroPointUrl, driverStatus] = loadNumber
    ? await Promise.all([publicTrackingLink(loadNumber, userId), driverTrackingStatus(loadNumber, userId)])
    : [null, null]
  const providerUrl = macroPointUrl || storedUrl
  const location = shipment.current_location?.trim()
  const origin = [shipment.from_city, shipment.from_state].filter(Boolean).join(", ") || "Origin pending"
  const destination = [shipment.to_city, shipment.to_state].filter(Boolean).join(", ") || "Destination pending"

  return (
    <>
      <SiteHeader />
      <main className="min-h-[70vh] border-t border-border bg-grid-technical">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
          <Link
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1768b2] underline-offset-4 hover:underline"
            href={role === "carrier" ? "/portal" : "/portal/customer"}
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to {role === "carrier" ? "Carrier Portal" : "Shipper Portal"}
          </Link>

          <article className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <header className="bg-[#12345a] px-6 py-6 text-white sm:px-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-blue-200">
                    Load tracking
                  </p>
                  <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                    Load {shipment.shipment_id}
                  </h1>
                  <p className="mt-1.5 text-sm text-blue-100">
                    {origin} → {destination}
                  </p>
                </div>
                <Badge value={shipment.status || "Unknown"} />
              </div>
            </header>

            <div className="p-6 sm:p-7">
              <dl className="grid gap-5 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                    <Navigation className="size-3.5 text-[#1768b2]" aria-hidden="true" />
                    Shipment status
                  </dt>
                  <dd className="mt-2 text-base font-semibold text-[#12345a]">
                    {shipment.status || "Unknown"}
                  </dd>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                  <dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                    <MapPin className="size-3.5 text-[#1768b2]" aria-hidden="true" />
                    Last reported location
                  </dt>
                  <dd className="mt-2 text-base font-semibold text-[#12345a]">
                    {location || "No location update has been reported yet."}
                  </dd>
                  {location && shipment.location_updated_at ? (
                    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="size-3.5" aria-hidden="true" />
                      Updated{" "}
                      {new Date(shipment.location_updated_at).toLocaleString("en-US", {
                        timeZone: "America/Chicago",
                        timeZoneName: "short",
                      })}
                    </p>
                  ) : null}
                </div>

                {driverStatus || (!providerUrl && shipment.tracking) ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:col-span-2">
                    <dt className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">
                      <Radio className="size-3.5 text-[#1768b2]" aria-hidden="true" />
                      Live driver tracking
                    </dt>
                    <dd className="mt-2 space-y-1 text-sm leading-6 text-slate-700">
                      {!providerUrl && shipment.tracking ? <p>{shipment.tracking}</p> : null}
                      {driverStatus ? <p>{driverStatus}</p> : null}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {providerUrl ? (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
                  <p className="text-sm text-slate-600">
                    {macroPointUrl
                      ? "Follow live GPS progress for this load on MacroPoint."
                      : "Follow live carrier GPS progress via the external tracking link."}
                  </p>
                  <a
                    href={providerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#12345a] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#174e83]"
                  >
                    {macroPointUrl ? "Open live tracking" : "Open carrier tracking"}
                    <span className="sr-only"> (opens in a new tab)</span>
                    <ExternalLink className="size-4" aria-hidden="true" />
                  </a>
                </div>
              ) : null}

              <p className="mt-6 border-t border-slate-200 pt-4 text-xs leading-5 text-slate-500">
                Need a live check call? Contact dispatch at{" "}
                <a
                  className="font-medium text-[#1768b2] underline underline-offset-4"
                  href="mailto:dispatch@fivenineslogistics.com"
                >
                  dispatch@fivenineslogistics.com
                </a>
                .
              </p>
            </div>
          </article>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
