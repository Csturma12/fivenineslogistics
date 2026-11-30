import zipcodes from "zipcodes"
import type { City } from "@/lib/freight-lanes"

const municipalPoints: Record<string, NonNullable<City["position"]>> = {
  "RANDOLPH, MO": { lat: 39.1556, lng: -94.4958 },
  "RICHWOOD, TX": { lat: 29.0561, lng: -95.4099 }, // Dashboard city directory
}

export function freightCity(name: string, state: string): City {
  name = name.trim().toUpperCase()
  state = state.trim().toUpperCase()
  const matches = zipcodes.lookupByName(name, state).filter((zip) =>
    Number.isFinite(zip.latitude) && Number.isFinite(zip.longitude) && (zip.latitude !== 0 || zip.longitude !== 0))
  const label = matches[0]?.city ?? name.toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
  // Municipalities that share another city's postal name.
  const position = matches.length ? {
    lat: matches.reduce((sum, zip) => sum + zip.latitude, 0) / matches.length,
    lng: matches.reduce((sum, zip) => sum + zip.longitude, 0) / matches.length,
  } : municipalPoints[`${name}, ${state}`] ?? null
  return { name: label, state, position }
}
