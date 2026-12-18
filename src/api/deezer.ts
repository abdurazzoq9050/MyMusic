import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { ApiError } from './http'
import type { Artist, Collection, Track } from './types'

/**
 * Deezer's public catalogue: nearly all released music, but only 30-second previews.
 * IDs carry a prefix so the rest of the app can tell them from Audius IDs.
 */
const PREFIX = 'dz-'
const BASE = 'https://api.deezer.com'
export const isDeezer = (id: string) => id.startsWith(PREFIX)
const raw = (id: string) => id.slice(PREFIX.length)

interface RawArtist { id: number; name: string; picture_big?: string; nb_fan?: number; nb_album?: number }
interface RawAlbum {
  id: number; title: string; cover_big?: string; nb_tracks?: number
  artist?: RawArtist; tracks?: { data: RawTrack[] }
}
interface RawTrack { id: number; title: string; preview: string; rank?: number; duration?: number; artist: RawArtist; album?: RawAlbum }
type Failure = { error?: { code: number } }

const image = (url?: string) => (url ? [url] : [])

const toTrack = (t: RawTrack, album?: RawAlbum): Track => ({
  kind: 'preview',
  id: PREFIX + t.id,
  title: t.title,
  artist: t.artist.name,
  artistId: PREFIX + t.artist.id,
  art: image(t.album?.cover_big ?? album?.cover_big),
  duration: 30,
  genre: '',
  mood: '',
  plays: t.rank ?? 0,
  // Preview links expire after some minutes, so the player asks for a fresh one.
  streamUrl: '',
})
/** Drops tracks without a preview and repeated releases of the same song. */
export function toPreviews(list: RawTrack[], album?: RawAlbum): Track[] {
  const seen = new Set<string>()
  return list
    .filter((t) => {
      const key = `${t.artist.name}|${t.title}`.toLowerCase()
      return t.preview && !seen.has(key) && seen.add(key)
    })
    .map((t) => toTrack(t, album))
}
const toArtist = (a: RawArtist): Artist => ({
  id: PREFIX + a.id, name: a.name, handle: '', bio: '', art: image(a.picture_big), cover: [],
  followers: a.nb_fan ?? 0, trackCount: 0,
})
const toAlbum = (a: RawAlbum): Collection => ({
  id: PREFIX + a.id, title: a.title, description: '', isAlbum: true, art: image(a.cover_big),
  ownerId: a.artist ? PREFIX + a.artist.id : '', ownerName: a.artist?.name ?? '',
  trackCount: a.nb_tracks ?? 0,
})

let calls = 0
/** Deezer sends no CORS headers; in a browser its documented way in is JSONP. */
function jsonp(url: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const name = `__deezer${calls++}`
    const script = document.createElement('script')
    const scope = window as unknown as Record<string, unknown>
    const finish = (fn: () => void) => {
      clearTimeout(timer)
      script.remove()
      // A late answer after the timeout must still find a function to call.
      scope[name] = () => delete scope[name]
      fn()
    }
    const timer = setTimeout(() => finish(() => reject(new Error('timeout'))), 12000)
    scope[name] = (data: unknown) => finish(() => resolve(data))
    script.onerror = () => finish(() => reject(new Error('network')))
    script.src = `${url}&output=jsonp&callback=${name}`
    document.head.append(script)
  })
}

async function get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))
  const url = `${BASE}${path}?${query}`
  let data: T & Failure
  try {
    data = Capacitor.isNativePlatform()
      ? (await CapacitorHttp.get({ url, connectTimeout: 12000, readTimeout: 12000 })).data
      : await jsonp(url)
  } catch {
    throw new ApiError('Каталог музыки не ответил. Проверьте интернет и попробуйте ещё раз.')
  }
  if (data.error) {
    throw new ApiError(
      data.error.code === 800
        ? 'Этой страницы больше нет в каталоге.'
        : 'Слишком много запросов к каталогу. Подождите несколько секунд и попробуйте ещё раз.',
    )
  }
  return data
}
type List<T> = { data: T[] }

export const deezer = {
  searchHits: async (q: string) =>
    toPreviews((await get<List<RawTrack>>('/search', { q, limit: 50 })).data),
  searchHitArtists: async (q: string) =>
    (await get<List<RawArtist>>('/search/artist', { q, limit: 10 })).data.map(toArtist),
  searchHitAlbums: async (q: string) =>
    (await get<List<RawAlbum>>('/search/album', { q, limit: 12 })).data.map(toAlbum),
  /** Deezer picks the chart by the listener's country. Genre 0 is all music. */
  hits: async (genre = 0, limit = 50) =>
    toPreviews((await get<List<RawTrack>>(`/chart/${genre}/tracks`, { limit })).data),
  hitAlbums: async (limit = 12) =>
    (await get<List<RawAlbum>>('/chart/0/albums', { limit })).data.map(toAlbum),

  artist: async (id: string) => toArtist(await get<RawArtist>(`/artist/${raw(id)}`)),
  artistTracks: async (id: string, limit: number) =>
    toPreviews((await get<List<RawTrack>>(`/artist/${raw(id)}/top`, { limit })).data),
  artistAlbums: async (id: string) =>
    (await get<List<RawAlbum>>(`/artist/${raw(id)}/albums`, { limit: 30 })).data.map(toAlbum),
  relatedArtists: async (id: string) =>
    (await get<List<RawArtist>>(`/artist/${raw(id)}/related`, { limit: 10 })).data.map(toArtist),
  collection: async (id: string) => toAlbum(await get<RawAlbum>(`/album/${raw(id)}`)),
  collectionTracks: async (id: string) => {
    const album = await get<RawAlbum>(`/album/${raw(id)}`)
    return toPreviews(album.tracks?.data ?? [], album)
  },
  /** The recording's real length, which previews do not carry. */
  song: async (id: string) => {
    const t = await get<RawTrack>(`/track/${raw(id)}`)
    return { artist: t.artist.name, title: t.title, duration: t.duration ?? 0 }
  },
  /** The track's own page; on a phone with Deezer installed, the app opens instead. */
  deezerUrl: (id: string) => `https://www.deezer.com/track/${raw(id)}`,
  previewUrl: async (id: string) => (await get<RawTrack>(`/track/${raw(id)}`)).preview,
}
