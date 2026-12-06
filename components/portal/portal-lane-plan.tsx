"use client"

import dynamic from "next/dynamic"
import { useMemo, useState } from "react"
import useSWR, { SWRConfig } from "swr"
import type { ReactNode } from "react"
import type { City } from "@/lib/freight-lanes"
import type { LaneBoardFeed } from "@/lib/lane-board"
import { useRequestCapacity } from "@/components/request-capacity-panel"
import { centralToday } from "@/lib/portal-contract"
import { lastPlanDate } from "@/lib/portal-load-window"

const Surface = dynamic(() => import("./portal-google-plan"), {
  ssr: false, loading: () => <p className="p-5 text-sm text-slate-300">Loading map…</p>,
})
type Position = NonNullable<City["position"]>
type Board = LaneBoardFeed & { positions?: Record<string, Position | null> }
type Truck = { city: string; state: string; deliveryDate: string; position?: Position | null }
export type PlanLane = {
  origin: string; destination: string; from?: Position | null; to?: Position | null
  count: number; pickupDate: string; matched: boolean
}
export type PlanCity = { label: string; position: Position; pickups: number; deliveries: number; trucks: number }
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
export function displayDay(iso: string) { return shortDate.format(new Date(iso + "T12:00:00Z")) }

async function fetchFeed<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" })
  if (!response.ok) throw new Error("Feed unavailable")
  return response.json()
}

function buildPlan(board: Board | undefined, trucks: Truck[] | undefined, day: string) {
  const cities = new Map<string, PlanCity>()
  const lanes: PlanLane[] = []
  function add(label: string, position: Position | undefined | null, role: "pickups" | "deliveries" | "trucks", count: number) {
    if (!position) return
    const key = label.trim().toUpperCase()
    const city = cities.get(key) ?? { label: key, position, pickups: 0, deliveries: 0, trucks: 0 }
    city[role] += count
    cities.set(key, city)
  }
  for (const lane of board?.lanes ?? []) {
    const dates = board!.days.map((date, index) => ({ date, count: lane.counts[index], match: lane.matchDays?.[index] }))
      .filter(d => d.count > 0 && (!day || day === d.date))
    if (!dates.length) continue
    const count = dates.reduce((sum, d) => sum + d.count, 0)
    const match = dates.find(d => d.match)
    const from = board?.positions?.[lane.origin], to = board?.positions?.[lane.destination]
    add(lane.origin, from, "pickups", count)
    add(lane.destination, to, "deliveries", count)
    lanes.push({ origin: lane.origin, destination: lane.destination, from, to, count,
      pickupDate: (match ?? dates[0]).date, matched: Boolean(match) })
  }
  // The full board includes trucks emptying up to two days before the plan starts.
  // A selected pickup day uses that same inclusive delivery window.
  const earliest = day ? new Date(Date.parse(day + "T00:00:00Z") - 2 * 86_400_000).toISOString().slice(0, 10) : ""
  let unmappedTrucks = 0
  for (const truck of trucks ?? []) {
    if (day && (truck.deliveryDate < earliest || truck.deliveryDate > day)) continue
    if (!truck.position) unmappedTrucks++
    add(`${truck.city}, ${truck.state}`, truck.position, "trucks", 1)
  }
  return { lanes, cities: Array.from(cities.values()), unmappedTrucks }
}

// Share one fresh cache between the map and its tables for each portal visit.
const visitCache = { provider: () => new Map() }
export function PortalFreightVisit({ children }: { children: ReactNode }) {
  return <SWRConfig value={visitCache}>{children}</SWRConfig>
}

export function PortalLanePlan({
  allowCustomDates = false,
  role = "customer",
}: {
  allowCustomDates?: boolean
  role?: "carrier" | "customer"
}) {
  const [range, setRange] = useState<{ from: string; through: string } | null>(null)
  const [from, setFrom] = useState("")
  const [through, setThrough] = useState("")
  const today = centralToday()
  const latest = lastPlanDate(today)
  const query = range ? "?" + new URLSearchParams(range).toString() : ""
  const { data: board, error } = useSWR("/api/portal-plan" + query, fetchFeed<Board & { trucks: Truck[] }>, { refreshInterval: 60_000 })
  const trucks = board?.trucks
  const days = board?.days ?? []
  const [selectedDay, setSelectedDay] = useState("")
  const day = days.includes(selectedDay) ? selectedDay : ""
  const { openLane } = useRequestCapacity()
  const { lanes, cities, unmappedTrucks } = useMemo(() => buildPlan(board, trucks, day), [board, trucks, day])
  const pickups = lanes.reduce((total, lane) => total + lane.count, 0)
  const repeats = lanes.filter(lane => lane.count > 1)
  const originCount = new Set(lanes.map(lane => lane.origin)).size
  const matchedCount = lanes.filter(lane => lane.matched).length
  const truckCount = cities.reduce((total, city) => total + city.trucks, unmappedTrucks)
  const period = day
    ? displayDay(day)
    : days.length > 0
      ? `${displayDay(days[0])} – ${displayDay(days[days.length - 1])}`
      : ""
  const summary = [
    { label: "Booked pickups in this plan", value: board && pickups, detail: period },
    {
      label: "Open lanes",
      value: board && lanes.length,
      detail: board && `${originCount} pickup ${originCount === 1 ? "origin" : "origins"}`,
    },
    {
      label: "Loads on repeat lanes",
      value: board && repeats.reduce((sum, lane) => sum + lane.count, 0),
      detail: board && `${repeats.length} ${repeats.length === 1 ? "lane" : "lanes"} with 2+ pickups`,
    },
    {
      label: "Our trucks getting empty",
      value: trucks && truckCount,
      detail: board && `${matchedCount} ${matchedCount === 1 ? "lane" : "lanes"} with a nearby match`,
    },
  ]
  return (
    <section id="portal-plan-title" aria-label="Five Nines Lane Plan" className="scroll-mt-24 text-slate-100">
      <dl aria-label="Lane Plan totals" className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-800 bg-slate-800 lg:grid-cols-4">
        {summary.map(({ label, value, detail }) => <div key={label} className="bg-[#0f172a] p-4 sm:p-5">
          <dt className="text-xs font-medium text-slate-300 sm:text-sm">{label}</dt>
          <dd className="mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value ?? "—"}</dd>
          {detail && <dd className="mt-1.5 text-xs text-slate-400">{detail}</dd>}
        </div>)}
      </dl>
      <div className="isolate overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a]">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Freight network</h2>
            <p className="mt-1 text-sm text-slate-300">
              {role === "carrier"
                ? "Live booked pickup corridors and Five Nines trucks getting empty across our network."
                : "Select a lane to request capacity for its pickup date."}
            </p>
          </div>
          {board && days.length > 0 && <label className="flex items-center gap-2 text-sm text-slate-200">Pickup day
            <select value={day} onChange={e => setSelectedDay(e.target.value)} className="rounded-md border border-slate-600 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100">
              <option value="">All days · {displayDay(days[0])}–{displayDay(days[days.length - 1])}</option>
              {days.map(date => <option key={date} value={date}>{displayDay(date)}</option>)}
            </select>
          </label>}
        </header>
        {allowCustomDates && <details className="border-b border-slate-800 px-5 py-3 text-sm">
          <summary className="cursor-pointer select-none font-medium text-slate-200 hover:text-white">
            Custom dates{range && ` · ${range.from} – ${range.through}`}
          </summary>
          <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={event => {
            event.preventDefault()
            setSelectedDay("")
            setRange({ from, through })
          }}>
            <label className="grid gap-1 text-xs text-slate-300">Start date
              <input type="date" required min={today} max={latest} value={from} onChange={e => setFrom(e.target.value)}
                className="rounded-md border border-slate-600 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100 [color-scheme:dark]" />
            </label>
            <label className="grid gap-1 text-xs text-slate-300">End date
              <input type="date" required min={from || today} max={latest} value={through} onChange={e => setThrough(e.target.value)}
                className="rounded-md border border-slate-600 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100 [color-scheme:dark]" />
            </label>
            <button className="rounded-md border border-emerald-400/70 bg-emerald-500/15 px-3.5 py-1.5 text-sm font-medium text-emerald-200 hover:bg-emerald-500/25" type="submit">Search dates</button>
            {range && <button type="button" className="px-2 py-1.5 text-sm text-slate-300 underline hover:text-white" onClick={() => {
              setFrom(""); setThrough(""); setRange(null); setSelectedDay("")
            }}>Reset to next 30 days</button>}
          </form>
        </details>}
        <ul aria-label="Map legend" className="flex flex-wrap gap-x-5 gap-y-2 border-b border-slate-800/80 px-5 py-3 text-xs text-slate-200">
          {([["Pickup", "h-3 rounded-full bg-amber-400"], ["Delivery", "h-3 rounded-full bg-cyan-400"],
            ["Booked lane", "h-0.5 bg-slate-400"], ["Repeat lane", "h-0.5 bg-teal-400"], ["Truck getting empty", "h-3 rounded-full border-2 border-violet-400"],
            ["Nearby match", "h-0 border-t-2 border-dashed border-green-400"]] as const).map(([label, style]) =>
            <li key={label} className="flex items-center gap-1.5"><span className={`inline-block w-3 ${style}`} aria-hidden="true" />{label}</li>)}
        </ul>
        {error && <p role="status" className="px-5 py-2 text-sm text-slate-300">{board ? "Showing the last available plan." : "The freight plan is temporarily unavailable."}</p>}
        <div className="relative h-[clamp(24rem,61vh,42rem)]"><Surface lanes={lanes} cities={cities} onLane={openLane} role={role} /></div>
        {board && !lanes.length && <p className="px-5 py-3 text-sm text-slate-300">No booked pickups for this period.</p>}
        {lanes.length > 0 && <details className="border-t border-slate-800 px-5 py-3 text-sm">
          <summary className="cursor-pointer select-none font-medium text-slate-200 hover:text-white">
            View {lanes.length} booked {lanes.length === 1 ? "lane" : "lanes"}
          </summary>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{lanes.map(lane =>
            <li key={JSON.stringify([lane.origin, lane.destination])}><button type="button" onClick={() => openLane(lane)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900/60 px-3.5 py-2.5 text-left transition-colors hover:border-slate-500 hover:bg-slate-800">
              <span className="font-medium text-slate-100">{lane.origin || "Unknown origin"} → {lane.destination || "Unknown destination"}</span>
              <span className="mt-0.5 block text-xs text-slate-300">{lane.matched ? "Nearby match" : "Pickup"} · {displayDay(lane.pickupDate)}</span>
            </button></li>)}</ul>
        </details>}
      </div>
    </section>
  )
}
