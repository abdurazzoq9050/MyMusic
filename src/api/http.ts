export class ApiError extends Error {}

/** GET JSON, trying each base URL in turn until one answers. */
export async function getJson<T>(
  bases: string[],
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<T> {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') query.set(key, String(value))
  }
  let status = 0
  for (const base of bases) {
    try {
      const res = await fetch(`${base}${path}?${query}`, { signal: AbortSignal.timeout(30000) })
      if (res.ok) return (await res.json()) as T
      status = res.status
      if (status === 404) break
    } catch {
      // Network failure or timeout: try the next mirror.
    }
  }
  throw new ApiError(
    status === 404
      ? 'Этой страницы больше нет в источнике.'
      : 'Музыкальный сервис не ответил. Проверьте интернет и попробуйте ещё раз.',
  )
}
