import { freightCity } from "@/lib/freight-city"
import type { City } from "@/lib/freight-lanes"

function publicTruck(row: unknown, positions: Map<string, City["position"]>) {
  if (typeof row !== "object" || row === null) return null
  const { city, state, deliveryDate, equipment, status } = row as Record<string, unknown>
  if (typeof city !== "string" || !city.trim() || typeof state !== "string" || !/^[A-Z]{2}$/.test(state)
    || typeof deliveryDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)
    || (equipment !== null && typeof equipment !== "string") || (status !== "Booked" && status !== "In transit")) {
    return null
  }
  const day = new Date(deliveryDate + "T00:00:00Z")
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== deliveryDate) return null
  const label = `${city}, ${state}`
  if (!positions.has(label)) positions.set(label, freightCity(city, state).position)
  return { city, state, deliveryDate, equipment, status, position: positions.get(label) }
}

export function readEmptyTrucks(rows: unknown) {
  const positions = new Map<string, City["position"]>()
  if (!Array.isArray(rows)) return null
  const trucks = []
  for (const row of rows) {
    const truck = publicTruck(row, positions)
    if (!truck) return null
    trucks.push(truck)
  }
  return trucks
}
