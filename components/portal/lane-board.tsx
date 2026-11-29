"use client"

import useSWR from "swr"
import { useRequestCapacity } from "@/components/request-capacity-panel"
import type { LaneBoardFeed } from "@/lib/lane-board"

const labelDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" })
const labelDay = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" })

async function fetchBoard(url: string): Promise<LaneBoardFeed> {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Lane board unavailable")
  return response.json()
}

export function LaneBoard() {
  const { openLane } = useRequestCapacity()
  const { data, error } = useSWR("/api/lane-board", fetchBoard, { refreshInterval: 60_000 })
  const days = data?.days.map(day => new Date(day + "T00:00:00Z")) ?? []
  return (
    <section aria-labelledby="lane-board-title" className="mt-8 overflow-hidden rounded-lg border border-border bg-card">
      <header className="border-b border-border p-5 sm:p-6">
        <h2 id="lane-board-title" className="text-2xl font-semibold tracking-tight">Lane board</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Five Nines booked pickups by lane{days.length > 0 && <> · {labelDate.formatRange(days[0], days[days.length - 1])}</>}
          {data && data.lanes.length > 0 && ". Select a daily count to request capacity."}
        </p>
      </header>
      {error && <p role="status" className="p-5 text-sm">{data ? "Showing the last available update." : "Lane counts are temporarily unavailable."}</p>}
      {!data && !error && <p role="status" className="p-5 text-sm">Loading booked lanes…</p>}
      {data && (data.lanes.length === 0 ? <p className="p-5 text-sm">No booked lanes in this window.</p> :
        <div className="overflow-x-auto">
          <table aria-labelledby="lane-board-title" className="w-full min-w-[52rem] text-sm tabular-nums">
            <thead className="text-xs text-muted-foreground"><tr>
              <th scope="col" className="sticky left-0 bg-card px-4 py-3 text-left">Lane</th>
              <th scope="col" className="px-2 text-center">Loads</th>
              {days.map((day, i) => <th key={data.days[i]} scope="col" className="px-2 text-center">
                <time dateTime={data.days[i]}><span className="block">{labelDay.format(day)}</span>{labelDate.format(day)}</time>
              </th>)}
              <th scope="col" className="px-4 text-left">Equipment</th>
            </tr></thead>
            <tbody>{data.lanes.map(({ origin, destination, counts, equipment }) =>
              <tr key={JSON.stringify([origin, destination])} className="border-t border-border">
                <th scope="row" className="sticky left-0 bg-card px-4 py-2 text-left font-medium">
                  {origin || "Unknown origin"}<span className="block text-xs text-muted-foreground">→ {destination || "Unknown destination"}</span>
                </th>
                <td className="px-2 text-center font-semibold">{counts.reduce((sum, count) => sum + count, 0)}</td>
                {counts.map((count, i) => <td key={data.days[i]} className="px-2 text-center">
                  {count > 0 ? (
                    <button type="button" className="min-h-8 min-w-8 cursor-pointer rounded bg-teal-100 px-2 font-semibold text-teal-900 hover:bg-teal-200 focus-visible:outline-2 focus-visible:outline-offset-2"
                      aria-label={`Request capacity for ${count} ${count === 1 ? "pickup" : "pickups"} from ${origin || "unknown origin"} to ${destination || "unknown destination"} on ${data.days[i]}`}
                      onClick={() => openLane({ origin, destination, pickupDate: data.days[i] })}>
                      {count}
                    </button>
                  ) : <span className="text-muted-foreground">0</span>}
                </td>)}
                <td className="px-4 text-xs">{equipment || "—"}</td>
              </tr>)}</tbody>
          </table>
        </div>)}
    </section>
  )
}
