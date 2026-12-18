import { computed, ref } from 'vue'
import { load, save } from '@/stores/storage'
import { ApiError } from './http'
import type { Collection, Track } from './types'

/**
 * Epidemic Sound: full tracks and curated collections, for users who enter their own API key in the settings.
 * The key stays on the device and goes only to Epidemic Sound. Search and collections are free;
 * each stream address costs credits on the Free plan, so it is asked for only when a track starts.
 * Their terms allow caching for an hour at most: do not give these results a useAsync cache key.
 */
const PREFIX = 'es-'
const BASE = 'https://api.epidemicsound.com/v0'
const SITE = 'https://www.epidemicsound.com'
const PAGE = 100
export const isEpidemic = (id: string) => id.startsWith(PREFIX)
const raw = (id: string) => encodeURIComponent(id.slice(PREFIX.length))

const key = ref(load('epidemic-key', ''))

type Images = { default?: string; S?: string; M?: string } | null
export interface RawTrack {
  id: string
  title: string
  mainArtists: string[]
  featuredArtists?: string[]
  length: number
  images?: Images
}
interface RawCollection { id: string; name: string; availableTracks?: number | null; images?: Images; tracks?: RawTrack[] }

const image = (images?: Images) => [images?.M, images?.default].filter((url): url is string => !!url)

export const toTrack = (t: RawTrack): Track => ({
  kind: 'track',
  id: PREFIX + t.id,
  title: t.title,
  artist: [...t.mainArtists, ...(t.featuredArtists ?? [])].join(', ') || 'Epidemic Sound',
  // The API has no artist pages.
  artistId: null,
  art: image(t.images),
  duration: t.length,
  // Genre names differ from those of Audius, which the wave would look them up in.
  genre: '',
  mood: '',
  plays: 0,
  // Stream links expire, so the player asks for a fresh one.
  streamUrl: '',
})
const toCollection = (c: RawCollection): Collection => ({
  id: PREFIX + c.id, title: c.name, description: '', isAlbum: false, art: image(c.images),
  ownerId: '', ownerName: 'Epidemic Sound', trackCount: c.availableTracks ?? 0,
})

const REFUSALS: Record<number, string> = {
  401: 'Epidemic Sound не принял ключ. Проверьте его в настройках.',
  402: 'На счёте Epidemic Sound закончились кредиты.',
  403: 'Тариф Epidemic Sound не даёт доступа к этой музыке.',
  404: 'Этого больше нет в каталоге Epidemic Sound.',
  429: 'Слишком много запросов к Epidemic Sound. Попробуйте позже.',
}

async function get<T>(path: string, params: Record<string, string | number> = {}, token = key.value): Promise<T> {
  if (!token) throw new ApiError('Добавьте ключ Epidemic Sound в настройках.')
  const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))
  let res: Response
  try {
    res = await fetch(`${BASE}${path}?${query}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new ApiError('Epidemic Sound не ответил. Проверьте интернет и попробуйте ещё раз.')
  }
  // Only one track or collection is gone, so the player may go on to the next: not an ApiError.
  if (res.status === 404) throw new Error(REFUSALS[404])
  if (!res.ok) throw new ApiError(REFUSALS[res.status] ?? 'Epidemic Sound не ответил. Попробуйте ещё раз позже.')
  return res.json()
}

export const epidemic = {
  connected: computed(() => !!key.value),
  /** Checks the key with a request that costs no credits, then keeps it. */
  async connect(token: string) {
    // Other characters cannot be sent in a header.
    if (!/^[\x21-\x7e]+$/.test(token)) throw new ApiError('В ключе есть лишние символы. Скопируйте его ещё раз.')
    await get('/collections', { limit: 1, excludeField: 'tracks' }, token)
    key.value = token
    save('epidemic-key', token)
  },
  disconnect() {
    key.value = ''
    save('epidemic-key', '')
  },

  search: async (term: string, limit = 30) =>
    // Without this order the API returns the least relevant tracks.
    (await get<{ tracks: RawTrack[] }>('/tracks/search', { term, limit, sort: 'Relevance', order: 'desc' })).tracks.map(toTrack),
  collections: async () =>
    (await get<{ collections: RawCollection[] }>('/collections', { limit: 20, excludeField: 'tracks' })).collections.map(toCollection),
  collection: async (id: string) => toCollection(await get<RawCollection>(`/collections/${raw(id)}`, { limit: 1 })),
  async collectionTracks(id: string) {
    const page = (offset: number) => get<RawCollection>(`/collections/${raw(id)}`, { limit: PAGE, offset })
    const first = await page(0)
    const offsets = Array.from({ length: Math.max(0, Math.ceil((first.availableTracks ?? 0) / PAGE) - 1) }, (_, i) => (i + 1) * PAGE)
    const rest = await Promise.all(offsets.map(page))
    return [first, ...rest].flatMap((c) => c.tracks ?? []).map(toTrack)
  },
  /** An HLS address of the whole track and the time it stops working. */
  async stream(track: Track) {
    const { url, expires } = await get<{ url: string; expires?: string }>(`/tracks/${raw(track.id)}/stream`)
    return { url, expires: Date.parse(expires ?? '') || 0, page: `${SITE}/music/search/?term=${encodeURIComponent(track.title)}` }
  },
}
