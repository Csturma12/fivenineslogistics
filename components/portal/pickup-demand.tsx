"use client"

import useSWR from "swr"
import Link from "next/link"
import { useEffect, useRef } from "react"
import type { PickupDemandFeed } from "@/lib/pickup-demand"

const dayLabel = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" })
const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })

async function fetchPickups(url: string): Promise<PickupDemandFeed> {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Pickup demand unavailable")
  return response.json()
}

function usePickupDemand() {
  return useSWR("/api/pickup-demand", fetchPickups, { refreshInterval: 60_000 })
}

export function TopPickupOrigins() {
  const { data, error } = usePickupDemand()
  const top = (data?.origins ?? []).map(({ city, state, counts }) => ({
    origin: [city, state].filter(Boolean).join(", ") || "Unknown origin",
    total: counts.reduce((sum, count) => sum + count, 0),
  })).sort((a, b) => b.total - a.total || a.origin.localeCompare(b.origin)).slice(0, 3)

  return (
    <section aria-labelledby="top-pickup-origins" className="mt-5 rounded-lg border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h3 id="top-pickup-origins" className="text-xl font-semibold tracking-tight">Top pickup origins</h3>
          <p className="mt-1 text-sm text-muted-foreground">Five Nines booked pickups{data && <> · {dateLabel.formatRange(new Date(data.days[0] + "T00:00:00Z"), new Date(data.days[6] + "T00:00:00Z"))}</>}</p>
        </div>
        <Link href="/portal/customer#pickup-demand-title" className="text-sm font-semibold text-blue-800 underline underline-offset-4">View full pickup table</Link>
      </div>
      {error && <p role="status" className="mt-4 text-sm">{data ? "Showing the last available update." : "Pickup demand is temporarily unavailable."}</p>}
      {!data && !error && <p role="status" className="mt-4 text-sm">Loading booked pickups…</p>}
      {data && (top.length ? <ol className="mt-4 grid gap-2 sm:grid-cols-3">
        {top.map(({ origin, total }) => <li key={origin} className="flex items-center justify-between gap-3 rounded-md bg-slate-50 px-4 py-3">
          <span className="text-sm font-medium">{origin}</span>
          <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-teal-800">{total} {total === 1 ? "pickup" : "pickups"}</span>
        </li>)}
      </ol> : <p className="mt-4 text-sm">No booked pickups in this window.</p>)}
    </section>
  )
}

export function PickupDemand({ onSelectPickup }: { onSelectPickup: (origin: string, date: string) => void }) {
  const { data, error } = usePickupDemand()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const heading = headingRef.current
    const activity = heading?.closest('[aria-label="Five Nines freight activity"]')
    if (!heading || !activity || window.location.hash !== "#" + heading.id) return

    // The map, empty trucks and state balance load above this deep link.
    const observer = new ResizeObserver(() => {
      heading.scrollIntoView({ block: "start", behavior: "instant" })
    })
    const events = ["wheel", "touchstart", "pointerdown", "keydown", "hashchange"]
    function stop() {
      observer.disconnect()
      window.clearTimeout(timer)
      for (const event of events) window.removeEventListener(event, stop, true)
    }
    const timer = window.setTimeout(stop, 15_000)
    for (const event of events) window.addEventListener(event, stop, { capture: true, passive: true })
    observer.observe(activity)
    return stop
  }, [])
  const days = (data?.days ?? []).map(day => new Date(day + "T00:00:00Z"))
  const origins = data?.origins ?? []
  const totals = days.map((_, index) => origins.reduce((sum, row) => sum + row.counts[index], 0))

  return (
    <section aria-labelledby="pickup-demand-title" className="mt-8 overflow-hidden rounded-lg border border-border bg-card">
      <header className="border-b border-border p-5 sm:p-6">
        <h2 ref={headingRef} id="pickup-demand-title" className="text-2xl font-semibold tracking-tight">Where and when trucks are needed</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Five Nines booked pickups by origin{data && <> · {dateLabel.formatRange(days[0], days[days.length - 1])}</>}
          {origins.length > 0 && ". Select a daily count to see lanes from that origin."}
        </p>
      </header>
      {error && <p role="status" className="p-5 text-sm">{data ? "Showing the last available update." : "Pickup demand is temporarily unavailable."}</p>}
      {!data && !error && <p role="status" className="p-5 text-sm">Loading booked pickups…</p>}
      {data && (origins.length === 0 ? <p className="p-5 text-sm">No booked pickups in this window.</p> : <div className="overflow-x-auto">
        <table aria-labelledby="pickup-demand-title" className="w-full min-w-[42rem] text-sm tabular-nums">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="sticky left-0 bg-card px-4 py-3 text-left">Pickup origin</th>
              {days.map((day, i) => (
                <th key={data.days[i]} scope="col" className="px-2 py-3 text-center">
                  <time dateTime={data.days[i]}><span className="block">{dayLabel.format(day)}</span>{dateLabel.format(day)}</time>
                </th>
              ))}
              <th scope="col" className="px-4 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {origins.map(({ city, state, counts }) => {
              const origin = [city, state].filter(Boolean).join(", ")
              return (
                <tr key={`${city},${state}`} className="border-t border-border">
                  <th scope="row" className="sticky left-0 bg-card px-4 py-2 text-left font-medium">{origin || "Unknown origin"}</th>
                  {counts.map((count, i) => (
                    <td key={data.days[i]} className="px-2 py-2 text-center">
                      {count > 0 ? (
                        <button type="button" aria-controls="portal-lane-board"
                          aria-label={`Show lanes from ${origin || "unknown origin"} on ${data.days[i]}`}
                          onClick={() => onSelectPickup(origin, data.days[i])}
                          className="min-h-8 min-w-8 cursor-pointer rounded bg-teal-100 px-2 font-semibold text-teal-900 hover:bg-teal-200 focus-visible:outline-2 focus-visible:outline-offset-2">
                          {count}
                        </button>
                      ) : <span className="text-muted-foreground">0</span>}
                    </td>
                  ))}
                  <td className="px-4 text-right font-semibold">{counts.reduce((sum, count) => sum + count, 0)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot className="border-t border-border font-semibold">
            <tr>
              <th scope="row" className="sticky left-0 bg-card px-4 py-3 text-left">All origins</th>
              {totals.map((count, i) => <td key={data.days[i]} className="text-center">{count}</td>)}
              <td className="px-4 text-right">{totals.reduce((sum, count) => sum + count, 0)}</td>
            </tr>
          </tfoot>
        </table>
      </div>)}
    </section>
  )
}
