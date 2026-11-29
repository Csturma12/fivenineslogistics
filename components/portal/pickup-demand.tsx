"use client"

import useSWR from "swr"
import type { PickupDemandFeed } from "@/lib/pickup-demand"

const dayLabel = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" })
const dateLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })

async function fetchPickups(url: string): Promise<PickupDemandFeed> {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Pickup demand unavailable")
  return response.json()
}

export function PickupDemand() {
  const { data, error } = useSWR("/api/pickup-demand", fetchPickups, { refreshInterval: 60_000 })
  const days = (data?.days ?? []).map(day => new Date(day + "T00:00:00Z"))
  const origins = data?.origins ?? []
  const totals = days.map((_, index) => origins.reduce((sum, row) => sum + row.counts[index], 0))

  return (
    <section aria-labelledby="pickup-demand-title" className="mt-8 overflow-hidden rounded-lg border border-border bg-card">
      <header className="border-b border-border p-5 sm:p-6">
        <h2 id="pickup-demand-title" className="text-2xl font-semibold tracking-tight">Where and when trucks are needed</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Five Nines booked pickups by origin{data && <> · {dateLabel.formatRange(days[0], days[days.length - 1])}</>}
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
            {origins.map(({ city, state, counts }) => (
              <tr key={`${city},${state}`} className="border-t border-border">
                <th scope="row" className="sticky left-0 bg-card px-4 py-2 text-left font-medium">{[city, state].filter(Boolean).join(", ") || "Unknown origin"}</th>
                {counts.map((count, i) => (
                  <td key={data.days[i]} className="px-2 py-2 text-center">
                    <span className={count ? "inline-block min-w-6 rounded bg-teal-100 px-1.5 py-0.5 font-semibold text-teal-900" : "text-muted-foreground"}>{count}</span>
                  </td>
                ))}
                <td className="px-4 text-right font-semibold">{counts.reduce((sum, count) => sum + count, 0)}</td>
              </tr>
            ))}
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
