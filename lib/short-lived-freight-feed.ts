import { centralToday } from "./portal-contract"

// Coalesce anonymous readers on each warm instance. Once expired, every reader
// waits for the new result. A Chicago day change also invalidates an in-flight read.
export function shortLivedFreightFeed<T>(load: () => Promise<T>) {
  let current: { day: string; expires: number; value: Promise<T> } | undefined

  return async function read(): Promise<T> {
    const day = centralToday()
    if (!current || current.day !== day || Date.now() >= current.expires) {
      const entry = { day, expires: Infinity, value: load() }
      current = entry
      entry.value.then(
        () => { entry.expires = Date.now() + 3_000 },
        () => { if (current === entry) current = undefined },
      )
    }
    const result = await current.value
    return centralToday() === day ? result : read()
  }
}
