export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`razzmuzz:${key}`)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(`razzmuzz:${key}`, JSON.stringify(value))
  } catch {
    // Storage is full or blocked; the app still works for this visit.
  }
}
