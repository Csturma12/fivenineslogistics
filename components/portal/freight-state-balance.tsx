"use client"

import useSWR from "swr"
import type { StateBalance } from "@/lib/state-balance"

const dates = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })

async function fetchBalance(url: string): Promise<StateBalance> {
  const response = await fetch(url)
  if (!response.ok) throw new Error("Freight balance unavailable")
  return response.json()
}

export function FreightStateBalance() {
  const { data, error } = useSWR("/api/state-balance", fetchBalance, { refreshInterval: 60_000 })
  const max = Math.max(1, ...(data?.states ?? []).map(row => Math.max(row.leaving, row.arriving)))
  return (
    <section aria-labelledby="state-balance-title" className="mt-8 overflow-hidden rounded-lg border border-border bg-card">
      <header className="border-b border-border p-5 sm:p-6">
        <h2 id="state-balance-title" className="text-2xl font-semibold tracking-tight">Freight balance by state</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Five Nines booked loads by pickup date{data && <> · {dates.formatRange(new Date(data.from), new Date(data.through))}</>}
        </p>
      </header>
      {error && <p role="status" className="p-5 text-sm">{data ? "Showing the last available update." : "Freight balance is temporarily unavailable."}</p>}
      {!data && !error && <p role="status" className="p-5 text-sm">Loading freight balance…</p>}
      {data && (data.states.length === 0 ? <p className="p-5 text-sm">No booked loads in this pickup window.</p> : (
        <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
          <table aria-labelledby="state-balance-title" className="w-full table-fixed text-sm tabular-nums">
            <thead className="text-xs uppercase text-muted-foreground">
              <tr><th scope="col" className="pb-2 text-right">Leaving</th><th scope="col" className="w-16 pb-2">State</th><th scope="col" className="pb-2 text-left">Arriving</th></tr>
            </thead>
            <tbody>
              {data.states.map(({ state, leaving, arriving }) => (
                <tr key={state} className="border-t border-border">
                  <td className="py-2"><div className="flex items-center gap-2">
                    <span className="w-8 shrink-0 text-right">{leaving}</span>
                    <span aria-hidden="true" className="flex flex-1 justify-end"><span className="h-2 rounded-full bg-teal-600" style={{ width: `${100 * leaving / max}%` }} /></span>
                  </div></td>
                  <th scope="row" className="text-center font-semibold">{state}</th>
                  <td className="py-2"><div className="flex items-center gap-2">
                    <span aria-hidden="true" className="flex flex-1"><span className="h-2 rounded-full bg-amber-500" style={{ width: `${100 * arriving / max}%` }} /></span>
                    <span className="w-8 shrink-0">{arriving}</span>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  )
}
