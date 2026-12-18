import { Capacitor, registerPlugin } from '@capacitor/core'
import { ApiError, isEpidemic, music, type Track } from './api'
import { sameRecording, type Song } from './match'

/**
 * Finds full-length audio that may be streamed. A matching name is never enough:
 *   Audius         only from the artist's own verified account, through the official API
 *   archive.org    Creative Commons and public domain releases of curated collections
 *   Wikimedia Commons   by link only
 *   Epidemic Sound      its own catalogue, with the user's API key
 * For archive.org and Wikimedia Commons, LicenseValidator.kt confirms the license before yt-dlp looks up the address.
 * Nothing is downloaded: the result is an address for the player.
 */
export interface AudioStream {
  url: string
  headers: Record<string, string>
  title: string
  artist: string
  /** Seconds. */
  duration: number
  source: string
  /** The recording's page at the source. */
  page: string
  /** Null when the source's own terms cover listening, as on Audius. */
  license: { name: string; url: string } | null
  /** When the address stops working, in milliseconds, if the source says so. */
  expires?: number
}

export interface Album {
  title: string
  artist: string
  tracks: { title: string; duration: number; url: string }[]
}
export interface ResolveError { code?: string; data?: { album?: Album } }

/** Android only. See AudioSourcePlugin.kt. */
const native = registerPlugin<{
  getStreamUrl(options: { page: string }): Promise<AudioStream>
  cancelResolution(): Promise<void>
}>('AudioSource')

const ARCHIVE = 'https://archive.org'
const KEEP = 30 * 60_000
const SHORT_KEEP = 5 * 60_000
const LINK = 'link-'
const onPhone = () => Capacitor.isNativePlatform()

const isYouTubePage = (page: string) =>
  /^https?:\/\/(?:www\.|m\.|music\.)?youtube\.com\/|^https?:\/\/(?:www\.)?youtu\.be\//i.test(page)

const ttlFor = (key: string, stream: AudioStream | null) => {
  if (!stream) return KEEP
  if (stream.source === 'youtube.com' || isYouTubePage(key.startsWith(LINK) ? key.slice(LINK.length) : stream.page)) {
    return SHORT_KEEP
  }
  return KEEP
}

async function fromAudius(song: Song): Promise<AudioStream | null> {
  const hit = (await music.verifiedTracks(`${song.artist} ${song.title}`)).find((t) => sameRecording(t, song))
  return hit
    ? { url: hit.streamUrl, headers: {}, title: hit.title, artist: hit.artist, duration: hit.duration, source: 'Audius', page: hit.page, license: null }
    : null
}

interface ArchiveFile { name: string; title?: string; length?: string; artist?: string; creator?: string }
/** "269.5" or "04:29" to seconds. */
export const seconds = (length = '') => length.split(':').reduce((sum, part) => sum * 60 + Number(part), 0) || 0

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

async function fromArchive(song: Song): Promise<AudioStream | null> {
  const artist = song.artist.replace(/["\\]/g, ' ')
  const query = new URLSearchParams({
    q: `collection:netlabels AND mediatype:audio AND licenseurl:* AND creator:"${artist}"`,
    'fl[]': 'identifier', rows: '6', output: 'json',
  })
  const { response } = await getJson<{ response: { docs: { identifier: string }[] } }>(`${ARCHIVE}/advancedsearch.php?${query}`)
  const pages = await Promise.all(response.docs.map(async ({ identifier }) => {
    const item = await getJson<{ metadata: { creator?: string | string[] }; files: ArchiveFile[] }>(`${ARCHIVE}/metadata/${identifier}`)
    const file = item.files.find((f) => /\.(mp3|ogg|flac)$/i.test(f.name) && f.title && sameRecording(
      { artist: f.artist ?? f.creator ?? [item.metadata.creator ?? ''].flat().join(', '), title: f.title, duration: seconds(f.length) }, song,
    ))
    // A track's address names the original upload; the page works with that name only.
    return file && `${ARCHIVE}/details/${identifier}/${encodeURIComponent(originalName(file, item.files))}`
  }))
  const page = pages.find(Boolean)
  return page ? await native.getStreamUrl({ page }) : null
}
function originalName(file: ArchiveFile & { original?: string }, files: ArchiveFile[]) {
  return files.some((f) => f.name === file.original) ? file.original! : file.name
}

const HLS = 'application/vnd.apple.mpegurl'
async function fromEpidemic(track: Track): Promise<AudioStream> {
  // Checked first, because an address costs credits.
  if (!onPhone() && !document.createElement('audio').canPlayType(HLS)) {
    throw new ApiError('Этот браузер не воспроизводит музыку Epidemic Sound. Откройте приложение на телефоне.')
  }
  const { url, page, expires } = await music.epidemic.stream(track)
  return {
    url, page, expires: expires || undefined, headers: {}, title: track.title, artist: track.artist,
    duration: track.duration, source: 'Epidemic Sound', license: null,
  }
}

const cache = new Map<string, { stream: AudioStream | null; at: number }>()
const lookups = new Map<string, Promise<AudioStream | null>>()

export const isLink = (track: Track) => track.id.startsWith(LINK)

/** A track for a page on archive.org or Wikimedia Commons. It stays valid: the address is looked up on each start. */
export const linkTrack = (page: string, about: { title: string; artist: string; duration: number }): Track => ({
  kind: 'external',
  id: LINK + page,
  title: about.title,
  artist: about.artist || 'Неизвестный артист',
  artistId: null,
  art: page.startsWith(`${ARCHIVE}/details/`) ? [`${ARCHIVE}/services/img/${page.split('/')[4]}`] : [],
  duration: Math.round(about.duration),
  genre: '', mood: '', plays: 0, streamUrl: '',
})

/** The stream of a page, or a rejection with a `ResolveError`. */
export async function getStreamUrl(page: string): Promise<AudioStream> {
  if (!onPhone()) throw { code: 'PHONE_ONLY' } satisfies ResolveError
  const raw = await native.getStreamUrl({ page })
  const stream: AudioStream = { ...raw, headers: raw.headers ?? {} }
  const key = LINK + stream.page
  cache.set(key, { stream, at: Date.now() })
  return stream
}

async function find(track: Track): Promise<AudioStream | null> {
  if (isLink(track)) return getStreamUrl(track.id.slice(LINK.length))
  if (isEpidemic(track.id)) return fromEpidemic(track)
  const song = await music.song(track.id)
  const results = await Promise.allSettled([fromAudius(song), onPhone() ? fromArchive(song) : null])
  const stream = results.map((r) => (r.status === 'fulfilled' ? r.value : null)).find(Boolean) ?? null
  // "Not found" counts only if every source answered.
  if (!stream && results.some((r) => r.status === 'rejected')) throw new Error('A source did not answer')
  return stream
}

/** An authorized full-length stream of the track, or null when there is none. */
export function resolveStream(track: Track): Promise<AudioStream | null> {
  const known = cache.get(track.id)
  // Asking again may cost credits, so a dated address is used until a minute before it expires.
  const until = known && (known.stream?.expires ? known.stream.expires - 60_000 : known.at + ttlFor(track.id, known.stream))
  if (until && Date.now() < until) {
    return Promise.resolve(known.stream)
  }
  const running = lookups.get(track.id)
  if (running) return running
  const lookup = find(track)
    .then((stream) => {
      cache.set(track.id, { stream, at: Date.now() })
      return stream
    })
    .finally(() => lookups.delete(track.id))
  lookups.set(track.id, lookup)
  return lookup
}

/** Looks the stream up again, for when its address has stopped working. */
export function refreshStream(track: Track): Promise<AudioStream | null> {
  cache.delete(track.id)
  return resolveStream(track)
}

/** Remembers that the track has no working stream, so its preview plays. */
export const giveUp = (track: Track) => void cache.set(track.id, { stream: null, at: Date.now() })

export function cancelResolution() {
  if (onPhone()) void native.cancelResolution().catch(() => {})
}
