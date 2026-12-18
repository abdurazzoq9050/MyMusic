import { ref, shallowRef } from 'vue'
import { load, save } from './stores/storage'

/**
 * Loads data now and on reload(); only the latest request may set the result.
 * With a cache key, the previous visit's data shows until the new data arrives.
 */
export function useAsync<T>(fn: () => Promise<T>, cacheKey?: string) {
  const data = shallowRef<T | null>(cacheKey ? load<T | null>(cacheKey, null) : null)
  const error = ref('')
  const loading = ref(false)
  let latest = 0
  async function reload() {
    const mine = ++latest
    loading.value = true
    error.value = ''
    try {
      const result = await fn()
      if (mine !== latest) return
      data.value = result
      if (cacheKey) save(cacheKey, result)
    } catch (e) {
      if (mine === latest) error.value = (e as Error).message
    } finally {
      if (mine === latest) loading.value = false
    }
  }
  void reload()
  return { data, error, loading, reload }
}
