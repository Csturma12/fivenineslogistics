import { centralToday } from "./portal-contract"

const windowMs = 30_000

// Share an in-flight read and give every cache layer the same absolute deadline.
// Chicago midnight is also a UTC half-minute boundary, including on DST dates.
export function shortLivedFreightFeed<T>(load: () => Promise<T>) {
  type Snapshot = { data: T; expiresAt: number }
  let current: { day: string; expires: number; value: Promise<Snapshot> } | undefined

  return async function read(): Promise<Snapshot> {
    const now = Date.now()
    const day = centralToday(new Date(now))
    if (!current || current.day !== day || now >= current.expires) {
      const expiresAt = now - now % windowMs + windowMs
      const value = load().then(data => ({ data, expiresAt }))
      const entry = { day, expires: Infinity, value }
      current = entry
      value.then(
        () => { entry.expires = expiresAt },
        () => { if (current === entry) current = undefined },
      )
    }
    const snapshot = await current.value
    return centralToday() === day ? snapshot : read()
  }
}

export function freightFeedResponse<T>(snapshot: { data: T | null; expiresAt: number }, error: string) {
  const seconds = Math.floor((snapshot.expiresAt - Date.now()) / 1_000)
  const headers = new Headers({ "Cache-Control": "no-store" })
  if (snapshot.data !== null && seconds > 0) {
    headers.set("Vercel-CDN-Cache-Control", `public, s-maxage=${seconds}, must-revalidate`)
  }
  return Response.json(snapshot.data ?? { error }, { status: snapshot.data === null ? 503 : 200, headers })
}
