import { computed } from 'vue'
import { pickClip, pickVideo, type Song, type Video } from '@/match'
import { load, save } from '@/stores/storage'
import { deezer, isDeezer } from './deezer'
import { google } from './google'
import { ApiError } from './http'
import type { Track } from './types'

/**
 * Finds a track's video and its music video so the app can open them in YouTube. Nothing is played or downloaded here.
 * Needs the user's Google sign-in or a YouTube Data API key in VITE_YOUTUBE_KEY; without both, the search page opens instead.
 */
const KEY = import.meta.env.VITE_YOUTUBE_KEY as string | undefined
const BASE = 'https://www.googleapis.com/youtube/v3'
/** A search costs 100 of the 10,000 free daily units, and API data may be kept for 30 days. */
const DAY = 24 * 3600 * 1000
const KEEP = 30 * DAY

/** What one search found for a track. An empty string means "none", which is worth another look after a day. */
interface Found { id: string; clip?: string; at: number }
const known = () => load<Record<string, Found>>('youtube', {})
const fresh = (link: string | undefined, at: number) => link !== undefined && Date.now() - at < (link ? KEEP : DAY)

export const searchPage = (track: Track) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${track.artist} ${track.title}`)}`

/** "PT1H2M3S" to seconds. */
export function isoSeconds(iso: string) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso)
  return m ? Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : 0
}

export async function get<T>(path: string, params: Record<string, string>, signal: AbortSignal): Promise<T[]> {
  const url = (more = {}) => `${BASE}${path}?${new URLSearchParams({ ...params, ...more })}`
  const res = google.connected.value ? await google.fetch(url(), signal) : await fetch(url({ key: KEY! }), { signal })
  if (!res.ok) throw new Error(`YouTube ${res.status}`)
  return ((await res.json()) as { items?: T[] }).items ?? []
}

async function find(track: Track): Promise<Found> {
  // A browser only lets a click open a tab for about five seconds.
  const signal = AbortSignal.timeout(4000)
  const [song, found] = await Promise.all([
    isDeezer(track.id) ? deezer.song(track.id) : (track as Song),
    get<{ id: { videoId: string } }>('/search', {
      part: 'id', type: 'video', maxResults: '15', q: `${track.artist} ${track.title}`,
    }, signal),
  ])
  const items = !found.length ? [] : await get<{
    id: string
    snippet: { title: string; channelTitle: string }
    contentDetails: { duration: string }
  }>('/videos', { part: 'snippet,contentDetails', id: found.map((v) => v.id.videoId).join(',') }, signal)
  const videos: Video[] = items.map((v) => ({
    id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, seconds: isoSeconds(v.contentDetails.duration),
  }))
  const result = { id: pickVideo(song, videos)?.id ?? '', clip: pickClip(song, videos)?.id ?? '', at: Date.now() }
  const recent = Object.entries({ ...known(), [track.id]: result }).filter(([, v]) => Date.now() - v.at < KEEP).slice(-500)
  save('youtube', Object.fromEntries(recent))
  return result
}

/** The video that a track from YouTube itself is. */
const ownId = (track: Track) => track.id.slice(track.id.indexOf('-') + 1)
const watch = (id: string) => `https://www.youtube.com/watch?v=${id}`

/** A link to the track's own video, or to the search page when it cannot be told for certain. */
export async function youtubeUrl(track: Track): Promise<string> {
  if (track.kind === 'video') return watch(ownId(track))
  if (!clips.available.value) return searchPage(track)
  const hit = known()[track.id]
  let id = hit && fresh(hit.id, hit.at) ? hit.id : undefined
  if (id === undefined) {
    const late = new Promise<string>((done) => setTimeout(done, 4200, ''))
    id = await Promise.race([find(track).then((f) => f.id, () => ''), late])
  }
  return id ? watch(id) : searchPage(track)
}

/** Music videos. Looked up only on request: a day's quota is about a hundred searches. */
export const clips = {
  available: computed(() => !!KEY || google.connected.value),
  /** The ID of the track's music video, or of the plain full recording. Empty if there is none. */
  async find(track: Track, what: 'clip' | 'id' = 'clip'): Promise<string> {
    if (track.kind === 'video' && what === (track.clip ? 'clip' : 'id')) return ownId(track)
    const hit = known()[track.id]
    return hit && fresh(hit[what], hit.at)
      ? hit[what]!
      : (await find(track).catch(() => {
          throw new ApiError('YouTube не ответил. Попробуйте ещё раз позже.')
        }))[what]!
  },
}
