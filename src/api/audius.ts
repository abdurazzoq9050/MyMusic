import { getJson } from './http'
import type { Artist, Collection, Track } from './types'

const BASES = ['https://api.audius.co/v1', 'https://discoveryprovider.audius.co/v1']
const APP = 'razzmuzz'

type Images = { mirrors?: string[]; [size: string]: string | string[] | undefined } | null | undefined

export interface RawTrack {
  id: string
  title: string
  duration: number
  genre?: string | null
  mood?: string | null
  play_count?: number
  artwork?: Images
  user?: RawUser
  is_stream_gated?: boolean
  is_streamable?: boolean
  is_delete?: boolean
  permalink?: string
}
interface RawUser {
  id: string
  name: string
  handle: string
  is_verified?: boolean
  bio?: string | null
  follower_count?: number
  track_count?: number
  profile_picture?: Images
  cover_photo?: Images
}
interface RawPlaylist {
  id: string
  playlist_name: string
  description?: string | null
  is_album: boolean
  artwork?: Images
  track_count?: number
  user?: RawUser
}

/** The preferred size first, then the same file on each mirror host. */
export function imageUrls(images: Images, size: string): string[] {
  const main = images?.[size]
  if (typeof main !== 'string') return []
  const path = new URL(main).pathname
  return [main, ...(images?.mirrors ?? []).map((host) => host + path)]
}

export const toTrack = (t: RawTrack): Track => ({
  kind: 'track',
  id: t.id,
  title: t.title.trim(),
  artist: t.user?.name.trim() || 'Неизвестный артист',
  artistId: t.user?.id ?? null,
  art: imageUrls(t.artwork, '480x480'),
  duration: t.duration,
  genre: t.genre ?? '',
  mood: t.mood ?? '',
  plays: t.play_count ?? 0,
  streamUrl: `${BASES[0]}/tracks/${t.id}/stream?app_name=${APP}`,
})

/** Drops deleted tracks and ones their artist only streams to paying fans. */
export const toTracks = (list: RawTrack[] | null): Track[] =>
  (list ?? [])
    .filter((t) => !t.is_stream_gated && !t.is_delete && t.is_streamable !== false)
    .map(toTrack)

const toArtist = (u: RawUser): Artist => ({
  id: u.id,
  name: u.name.trim() || u.handle,
  handle: u.handle,
  bio: u.bio ?? '',
  art: imageUrls(u.profile_picture, '480x480'),
  cover: imageUrls(u.cover_photo, '2000x'),
  followers: u.follower_count ?? 0,
  trackCount: u.track_count ?? 0,
})

const toCollection = (p: RawPlaylist): Collection => ({
  id: p.id,
  title: p.playlist_name.trim(),
  description: p.description ?? '',
  isAlbum: p.is_album,
  art: imageUrls(p.artwork, '480x480'),
  ownerId: p.user?.id ?? '',
  ownerName: p.user?.name.trim() ?? '',
  trackCount: p.track_count ?? 0,
})

async function get<T>(path: string, params: Record<string, string | number | undefined> = {}) {
  return (await getJson<{ data: T }>(BASES, path, { ...params, app_name: APP })).data
}
const tracks = async (path: string, params = {}) => toTracks(await get<RawTrack[]>(path, params))
const artists = async (path: string, params = {}) =>
  ((await get<RawUser[]>(path, params)) ?? []).map(toArtist)
const collections = async (path: string, params = {}) =>
  ((await get<RawPlaylist[]>(path, params)) ?? []).map(toCollection)

/** Tracks that verified artists published themselves. Other accounts often post music that is not theirs. */
export const verified = (list: RawTrack[] | null) =>
  (list ?? [])
    .filter((t) => t.user?.is_verified)
    .flatMap((t) => toTracks([t]).map((track) => ({ ...track, page: `https://audius.co${t.permalink ?? ''}` })))

export type Period = 'week' | 'month' | 'allTime'

export const audius = {
  trending: (o: { genre?: string; time?: Period; limit?: number } = {}) =>
    tracks('/tracks/trending', { limit: 50, ...o }),
  underground: (limit = 20) => tracks('/tracks/trending/underground', { limit }),
  searchTracks: (
    query: string,
    o: { genre?: string; mood?: string; limit?: number; sort_method?: string } = {},
  ) => tracks('/tracks/search', { query, limit: 30, ...o }),

  verifiedTracks: async (query: string) => verified(await get<RawTrack[]>('/tracks/search', { query, limit: 10 })),

  artist: async (id: string) => toArtist(await get<RawUser>(`/users/${id}`)),
  artistTracks: (id: string, limit = 50) => tracks(`/users/${id}/tracks`, { sort: 'plays', limit }),
  artistAlbums: (id: string) => collections(`/users/${id}/albums`, { limit: 30 }),
  artistPlaylists: (id: string) => collections(`/users/${id}/playlists`, { limit: 30 }),
  relatedArtists: (id: string) => artists(`/users/${id}/related`, { limit: 8 }),
  searchArtists: (query: string) => artists('/users/search', { query, limit: 8 }),

  trendingCollections: (type: 'playlist' | 'album', limit = 12) =>
    collections('/playlists/trending', { type, limit }),
  searchCollections: (query: string) => collections('/playlists/search', { query, limit: 12 }),
  collection: async (id: string) => {
    const data = await get<RawPlaylist | RawPlaylist[]>(`/playlists/${id}`)
    return toCollection(Array.isArray(data) ? data[0]! : data)
  },
  collectionTracks: (id: string) => tracks(`/playlists/${id}/tracks`),
}
