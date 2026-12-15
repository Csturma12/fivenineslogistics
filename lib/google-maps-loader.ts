/* eslint-disable @typescript-eslint/no-explicit-any -- the Maps JS API is loaded at runtime without bundled types */
declare global {
  interface Window {
    google?: any
    __fiveNinesMapsReady?: () => void
    gm_authFailure?: () => void
  }
}

export const MAPS_KEY = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
export const MAP_ID = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID

let mapsPromise: Promise<any> | null = null

export function loadGoogleMaps(key: string): Promise<any> {
  if (window.google?.maps?.Map) return Promise.resolve(window.google)
  if (mapsPromise) return mapsPromise
  mapsPromise = new Promise((resolve, reject) => {
    window.__fiveNinesMapsReady = () => resolve(window.google)
    const script = document.createElement("script")
    const params = new URLSearchParams({
      key,
      v: "weekly",
      loading: "async",
      libraries: "marker",
      callback: "__fiveNinesMapsReady",
    })
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`
    script.async = true
    script.onerror = () => {
      mapsPromise = null
      reject(new Error("Google Maps failed to load"))
    }
    document.head.appendChild(script)
  })
  return mapsPromise
}
