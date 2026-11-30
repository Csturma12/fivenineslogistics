"use client"

import useSWR from "swr"
import { useRef, useState } from "react"
import { Truck } from "lucide-react"
import { useRequestCapacity } from "@/components/request-capacity-panel"
import type { LaneBoardFeed } from "@/lib/lane-board"
import { PickupDemand } from "./pickup-demand"

const labelDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
const labelDay = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" })

async function fetchBoard(url: string): Promise<LaneBoardFeed> {
  const response = await fetch(url, { cache: "no-store" })
  if (!response.ok) throw new Error("Lane board unavailable")
  return response.json()
}

export function PickupLaneBoard() {
  const [selection, setSelection] = useState<{ origin: string; date: string } | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { openLane } = useRequestCapacity()
  const { data, error } = useSWR("/api/lane-board", fetchBoard, { refreshInterval: 60_000 })
  const days = (data?.days ?? []).map((iso, index) => ({ iso, index, date: new Date(iso + "T00:00:00Z") }))
  const columns = selection ? days.filter(day => day.iso === selection.date) : days
  const lanes = (data?.lanes ?? []).filter(lane => !selection || (
    lane.origin.toUpperCase() === selection.origin.toUpperCase() && columns.some(day => lane.counts[day.index] > 0)
  ))
  function selectPickup(origin: string, date: string) {
    setSelection({ origin, date })
    headingRef.current?.focus({ preventScroll: true })
    headingRef.current?.scrollIntoView({ block: "start" })
  }
  return (
    <>
      <PickupDemand onSelectPickup={selectPickup} />
      <section id="portal-lane-board" aria-labelledby="lane-board-title" className="mt-8 overflow-hidden rounded-lg border border-border bg-card">
        <header className="border-b border-border p-5 sm:p-6">
          <h2 ref={headingRef} tabIndex={-1} id="lane-board-title" className="scroll-mt-24 text-2xl font-semibold tracking-tight">Lane board</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Five Nines booked pickups by lane{selection
              ? <> · {selection.origin || "Unknown origin"} · <time dateTime={selection.date}>{labelDate.format(new Date(selection.date + "T00:00:00Z"))}</time></>
              : days.length > 0 && <> · {labelDate.formatRange(days[0].date, days[days.length - 1].date)}</>}
            {lanes.length > 0 && ". Select a daily count to request capacity."}
          </p>
          {lanes.length > 0 && <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <Truck aria-hidden="true" size={18} className="shrink-0 text-purple-700" />
            Purple counts indicate a Five Nines truck getting empty nearby.
          </p>}
          {selection && <button type="button" onClick={() => { setSelection(null); headingRef.current?.focus() }}
            className="mt-2 text-sm font-semibold text-blue-800 underline underline-offset-4">Show all lanes</button>}
        </header>
        {error && <p role="status" className="p-5 text-sm">{data ? "Showing the last available update." : "Lane counts are temporarily unavailable."}</p>}
        {!data && !error && <p role="status" className="p-5 text-sm">Loading booked lanes…</p>}
        {data && (lanes.length === 0 ? <p className="p-5 text-sm">{selection ? "No booked lanes for this origin and date." : "No booked lanes in this window."}</p> :
          <div className="overflow-x-auto">
            <table aria-labelledby="lane-board-title" className={`w-full text-sm tabular-nums ${selection ? "" : "min-w-[52rem]"}`}>
              <thead className="text-xs text-muted-foreground"><tr>
                <th scope="col" className="sticky left-0 bg-card px-4 py-3 text-left">Lane</th>
                {!selection && <th scope="col" className="px-2 text-center">Loads</th>}
                {columns.map(({ iso, date }) => <th key={iso} scope="col" className="px-2 text-center">
                  <time dateTime={iso}><span className="block">{labelDay.format(date)}</span>{labelDate.format(date)}</time>
                </th>)}
                <th scope="col" className="px-4 text-left">Equipment</th>
              </tr></thead>
              <tbody>{lanes.map(({ origin, destination, counts, matchDays, equipment }) =>
                <tr key={JSON.stringify([origin, destination])} className="border-t border-border">
                  <th scope="row" className="sticky left-0 bg-card px-4 py-2 text-left font-medium">
                    {origin || "Unknown origin"}<span className="block text-xs text-muted-foreground">→ {destination || "Unknown destination"}</span>
                  </th>
                  {!selection && <td className="px-2 text-center font-semibold">{counts.reduce((sum, count) => sum + count, 0)}</td>}
                  {columns.map(({ iso, index }) => {
                    const count = counts[index]
                    const nearbyTruck = matchDays?.[index] ?? false
                    return (
                      <td key={iso} className="px-2 text-center">
                        {count > 0 ? (
                          <button type="button" className={`inline-flex min-h-8 min-w-8 cursor-pointer items-center justify-center gap-1 rounded px-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 ${nearbyTruck ? "bg-purple-700 text-white hover:bg-purple-800" : "bg-teal-100 text-teal-900 hover:bg-teal-200"}`}
                            aria-label={`Request capacity for ${count} ${count === 1 ? "pickup" : "pickups"} from ${origin || "unknown origin"} to ${destination || "unknown destination"} on ${iso}${nearbyTruck ? ", Five Nines truck getting empty nearby" : ""}`}
                            onClick={() => openLane({ origin, destination, pickupDate: iso })}>
                            {nearbyTruck && <Truck aria-hidden="true" size={14} />}
                            {count}
                          </button>
                        ) : <span className="text-muted-foreground">0</span>}
                      </td>
                    )
                  })}
                  <td className="px-4 text-xs">{equipment || "—"}</td>
                </tr>)}</tbody>
            </table>
          </div>)}
      </section>
    </>
  )
}
