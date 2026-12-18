import { pickVideo, type Video } from '@/match'
import { load, save } from '@/stores/storage'
import { deezer } from './deezer'
import type { Track } from './types'

/**
 * Finds a Deezer track's video so the app can open it in YouTube. Nothing is played or downloaded here.
 * Needs a YouTube Data API key in VITE_YOUTUBE_KEY; without one, the search page opens instead.
 */
const KEY = import.meta.env.VITE_YOUTUBE_KEY as string | undefined
const BASE = 'https://www.googleapis.com/youtube/v3'
/** A search costs 100 of the 10,000 free daily units, and API data may be kept for 30 days. */
const KEEP = 30 * 24 * 3600 * 1000

export const searchPage = (track: Track) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${track.artist} ${track.title}`)}`

/** "PT1H2M3S" to seconds. */
export function isoSeconds(iso: string) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso)
  return m ? Number(m[1] ?? 0) * 86400 + Number(m[2] ?? 0) * 3600 + Number(m[3] ?? 0) * 60 + Number(m[4] ?? 0) : 0
}

async function get<T>(path: string, params: Record<string, string>, signal: AbortSignal): Promise<T[]> {
  const res = await fetch(`${BASE}${path}?${new URLSearchParams({ ...params, key: KEY! })}`, { signal })
  if (!res.ok) throw new Error(`YouTube ${res.status}`)
  return ((await res.json()) as { items?: T[] }).items ?? []
}

async function find(track: Track): Promise<string> {
  // A browser only lets a click open a tab for about five seconds.
  const signal = AbortSignal.timeout(4000)
  const [song, found] = await Promise.all([
    deezer.song(track.id),
    get<{ id: { videoId: string } }>('/search', {
      part: 'id', type: 'video', maxResults: '15', q: `${track.artist} ${track.title}`,
    }, signal),
  ])
  if (!found.length) return ''
  const items = await get<{
    id: string
    snippet: { title: string; channelTitle: string }
    contentDetails: { duration: string }
  }>('/videos', { part: 'snippet,contentDetails', id: found.map((v) => v.id.videoId).join(',') }, signal)
  const videos: Video[] = items.map((v) => ({
    id: v.id, title: v.snippet.title, channel: v.snippet.channelTitle, seconds: isoSeconds(v.contentDetails.duration),
  }))
  return pickVideo(song, videos)?.id ?? ''
}

/** A link to the track's own video, or to the search page when it cannot be told for certain. */
export async function youtubeUrl(track: Track): Promise<string> {
  if (!KEY) return searchPage(track)
  const known = load<Record<string, { id: string; at: number }>>('youtube', {})
  const hit = known[track.id]
  let id = hit && Date.now() - hit.at < KEEP ? hit.id : ''
  if (!id) {
    const late = new Promise<string>((done) => setTimeout(done, 4200, ''))
    id = await Promise.race([find(track).catch(() => ''), late])
    if (id) {
      const recent = Object.entries({ ...known, [track.id]: { id, at: Date.now() } })
        .filter(([, v]) => Date.now() - v.at < KEEP).slice(-500)
      save('youtube', Object.fromEntries(recent))
    }
  }
  return id ? `https://www.youtube.com/watch?v=${id}` : searchPage(track)
}
