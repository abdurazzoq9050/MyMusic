import { isClipTitle, plain } from '@/match'
import { load, save } from '@/stores/storage'
import { ApiError } from './http'
import type { Artist, Collection, Track } from './types'
import { get, isoSeconds } from './youtube'

/**
 * YouTube as the catalogue: songs are videos, artists are channels and albums are playlists.
 * Uses the official Data API. A search costs 100 of the 10,000 free daily units, any other call costs 1,
 * so results are kept for a day and everything but a search goes through the cheap calls.
 */
const VIDEO = 'yt-'
const CHANNEL = 'ytc-'
const PLAYLIST = 'ytp-'
export const isYouTube = (id: string) => /^yt[cp]?-/.test(id)
const raw = (id: string) => id.slice(id.indexOf('-') + 1)

interface Thumbs { medium?: { url: string }; high?: { url: string }; maxres?: { url: string } }
interface Snippet { title: string; description: string; channelId: string; channelTitle: string; thumbnails: Thumbs }
export interface RawVideo {
  id: string
  snippet: Snippet & { categoryId: string }
  contentDetails: { duration: string }
  status?: { embeddable: boolean }
  statistics?: { viewCount?: string }
}
interface RawChannel {
  id: string
  snippet: Snippet
  statistics: { subscriberCount?: string; videoCount?: string }
  contentDetails: { relatedPlaylists: { uploads?: string } }
}
interface RawPlaylist { id: string; snippet: Snippet; contentDetails: { itemCount: number } }
interface RawHit { id: { videoId?: string; channelId?: string; playlistId?: string } }

/** The wide pictures; the "high" one has black bars. */
const art = (t: Thumbs = {}) => [t.maxres, t.medium, t.high].flatMap((i) => (i ? [i.url] : []))
const squash = (s: string) => plain(s).replaceAll(' ', '')
/** The artist's name in a channel's: "Queen - Topic", "QueenVEVO", "Queen Official". */
export const channelName = (name: string) =>
  name.replace(/ - Topic$/, '').replace(/\s*VEVO$/i, '').replace(/\s+(official|music|official channel)$/i, '') || name

const NOTE = /\b(official|video|audio|lyrics?|clip|visuali[sz]er|mv|4k|hd|hq|explicit)\b|клип|видео|аудио|премьера|текст/i
/** Tells the artist from the title in a video's name. */
export function readTitle(title: string, channel: string): { artist: string; title: string } {
  const owner = channelName(channel)
  if (/ - Topic$/.test(channel)) return { artist: owner, title }
  const bare = title
    .replace(/\s*[([]([^)\]]*)[)\]]/g, (whole, note: string) => (NOTE.test(note) ? '' : whole))
    .replace(/\s*[|/]{1,2}\s*[^|/]*$/, (whole) => (NOTE.test(whole) ? '' : whole))
    .trim() || title
  const [, left, right] = /^(.+?)\s+[-–—]\s+(.+)$/.exec(bare) ?? []
  if (!left || !right) return { artist: owner, title: bare }
  return squash(right) === squash(owner) ? { artist: right, title: left } : { artist: left, title: right }
}

/** Music that may be played here. Leaves out shorts and hour-long mixes. */
export function toTracks(videos: RawVideo[]): Track[] {
  const seen = new Set<string>()
  return videos.flatMap((v) => {
    const duration = isoSeconds(v.contentDetails?.duration ?? '')
    if (v.snippet.categoryId !== '10' || v.status?.embeddable === false || duration < 45 || duration > 1200 || seen.has(v.id)) return []
    seen.add(v.id)
    const { artist, title } = readTitle(v.snippet.title, v.snippet.channelTitle)
    // A label's channel is not the artist's page.
    const own = squash(artist).includes(squash(channelName(v.snippet.channelTitle)))
    return [{
      kind: 'video' as const, id: VIDEO + v.id, title, artist, artistId: own ? CHANNEL + v.snippet.channelId : null,
      art: art(v.snippet.thumbnails), duration, genre: '', mood: '', plays: Number(v.statistics?.viewCount ?? 0),
      streamUrl: '', clip: isClipTitle(v.snippet.title),
    }]
  })
}
const toArtist = (c: RawChannel): Artist => ({
  id: CHANNEL + c.id, name: channelName(c.snippet.title), handle: '', bio: c.snippet.description,
  art: art({ medium: c.snippet.thumbnails.high ?? c.snippet.thumbnails.medium }), cover: [],
  followers: Number(c.statistics.subscriberCount ?? 0), trackCount: Number(c.statistics.videoCount ?? 0),
})
/** YouTube Music's own albums have these IDs; the rest are playlists people made. */
const isAlbum = (id: string) => id.startsWith('OLAK5uy_')
const toCollection = (p: RawPlaylist): Collection => ({
  id: PLAYLIST + p.id, title: p.snippet.title.replace(/^Album - /, ''), description: p.snippet.description, isAlbum: isAlbum(p.id),
  art: art(p.snippet.thumbnails), ownerId: CHANNEL + p.snippet.channelId, ownerName: channelName(p.snippet.channelTitle ?? ''),
  trackCount: p.contentDetails.itemCount,
})

async function ask<T>(path: string, params: Record<string, string>): Promise<T[]> {
  try {
    return await get<T>(path, params, AbortSignal.timeout(12000))
  } catch (e) {
    throw new ApiError(
      /403|429/.test((e as Error).message)
        ? 'YouTube отказал: дневной лимит закончился или YouTube Data API не включён в Google Cloud.'
        : /404/.test((e as Error).message)
          ? 'Этой страницы больше нет на YouTube.'
          : 'YouTube не ответил. Проверьте интернет и попробуйте ещё раз.',
    )
  }
}
/** Looks items up by ID, 50 at a time, and keeps their order. */
async function byId<T extends { id: string }>(path: string, part: string, ids: string[]): Promise<T[]> {
  const parts: string[][] = []
  for (let i = 0; i < ids.length; i += 50) parts.push(ids.slice(i, i + 50))
  const items = (await Promise.all(parts.map((some) => ask<T>(path, { part, id: some.join(','), maxResults: '50' })))).flat()
  const found = new Map(items.map((i) => [i.id, i]))
  return ids.flatMap((id) => found.get(id) ?? [])
}
const VIDEO_PARTS = 'snippet,contentDetails,status,statistics'
const videos = async (ids: string[]) => toTracks(await byId<RawVideo>('/videos', VIDEO_PARTS, ids))
const channels = (ids: string[]) => byId<RawChannel>('/channels', 'snippet,statistics,contentDetails', ids)
const playlistVideos = async (id: string) =>
  videos((await ask<{ contentDetails: { videoId: string } }>('/playlistItems', { part: 'contentDetails', playlistId: id, maxResults: '50' }))
    .map((i) => i.contentDetails.videoId))

const DAY = 24 * 3600 * 1000
/** Keeps what a search found for a day. */
async function kept<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const all = load<Record<string, { at: number; data: T }>>('youtube-searches', {})
  if (all[key] && Date.now() - all[key].at < DAY) return all[key].data
  const data = await fn()
  const recent = Object.entries({ ...load<typeof all>('youtube-searches', {}), [key]: { at: Date.now(), data } })
    .filter(([, v]) => Date.now() - v.at < DAY).sort((a, b) => a[1].at - b[1].at).slice(-20)
  save('youtube-searches', Object.fromEntries(recent))
  return data
}

export interface Hits { tracks: Track[]; artists: Artist[]; albums: Collection[] }

export const youtubeMusic = {
  search: (q: string): Promise<Hits> => kept(`all ${plain(q)}`, async () => {
    const found = await ask<RawHit>('/search', { part: 'id', type: 'video,channel,playlist', maxResults: '50', q })
    const ids = (key: keyof RawHit['id']) => found.flatMap((f) => f.id[key] ?? [])
    const [tracks, lists] = await Promise.all([
      videos(ids('videoId')),
      byId<RawPlaylist>('/playlists', 'snippet,contentDetails', ids('playlistId')),
    ])
    // The channels behind the songs are the likeliest artists.
    const behind = tracks.slice(0, 10).flatMap((t) => (t.artistId ? [raw(t.artistId)] : []))
    const asked = squash(q)
    const near = (a: Artist) => Number(asked.includes(squash(a.name)) || squash(a.name).includes(asked))
    const names = new Set<string>()
    const artists = (await channels([...new Set([...behind, ...ids('channelId')])])).map(toArtist)
      .sort((a, b) => near(b) - near(a) || b.followers - a.followers)
      .filter((a) => !names.has(squash(a.name)) && names.add(squash(a.name)))
    const albums = lists.filter((p) => p.contentDetails.itemCount > 1).map(toCollection)
      .sort((a, b) => Number(b.isAlbum) - Number(a.isAlbum))
    return { tracks, artists: artists.slice(0, 10), albums }
  }),
  genre: (label: string): Promise<Track[]> => kept(`genre ${label}`, async () =>
    videos((await ask<RawHit>('/search', { part: 'id', type: 'video', videoCategoryId: '10', maxResults: '50', q: `${label} хиты` }))
      .flatMap((f) => f.id.videoId ?? []))),
  /** The music chart of the phone's country, or the American one where YouTube has none. */
  async chart(limit: number): Promise<Track[]> {
    const own = navigator.language.split('-')[1]?.toUpperCase()
    for (const regionCode of new Set([own, 'US'])) {
      if (!regionCode) continue
      const items = await ask<RawVideo>('/videos', {
        part: VIDEO_PARTS, chart: 'mostPopular', videoCategoryId: '10', regionCode, maxResults: '50',
      }).catch((e) => {
        if (regionCode === 'US') throw e
        return []
      })
      const tracks = toTracks(items)
      if (tracks.length) return tracks.slice(0, limit)
    }
    return []
  },

  async artist(id: string): Promise<Artist> {
    const [channel] = await channels([raw(id)])
    if (!channel) throw new ApiError('Этой страницы больше нет на YouTube.')
    return toArtist(channel)
  },
  /** The channel's latest uploads, the most watched first. */
  async artistTracks(id: string, limit: number): Promise<Track[]> {
    const [channel] = await channels([raw(id)])
    const uploads = channel?.contentDetails.relatedPlaylists.uploads
    let tracks = uploads ? await playlistVideos(uploads).catch(() => []) : []
    // "Topic" channels keep no list of uploads.
    if (!tracks.length) {
      tracks = await kept(`channel ${id}`, async () =>
        videos((await ask<RawHit>('/search', { part: 'id', type: 'video', channelId: raw(id), order: 'viewCount', maxResults: '50' }))
          .flatMap((f) => f.id.videoId ?? [])))
    }
    return tracks.sort((a, b) => b.plays - a.plays).slice(0, limit)
  },
  async artistAlbums(id: string): Promise<Collection[]> {
    return (await ask<RawPlaylist>('/playlists', { part: 'snippet,contentDetails', channelId: raw(id), maxResults: '50' }))
      .filter((p) => p.contentDetails.itemCount > 0).map(toCollection)
  },
  relatedArtists: async (_id: string): Promise<Artist[]> => [],
  async collection(id: string): Promise<Collection> {
    const [list] = await byId<RawPlaylist>('/playlists', 'snippet,contentDetails', [raw(id)])
    if (!list) throw new ApiError('Этой страницы больше нет на YouTube.')
    return toCollection(list)
  },
  collectionTracks: (id: string) => playlistVideos(raw(id)),
}
