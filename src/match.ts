/** Decides whether two sources mean the same recording. Versions such as a remix or a live take differ. */

const VERSIONS = [
  'remix', 'mix', 'live', 'cover', 'karaoke', 'instrumental', 'acoustic', 'demo', 'edit', 'bootleg', 'mashup',
  'slowed', 'reverb', 'sped', 'nightcore', '8d', 'minus', 'reaction', 'tutorial', 'concert',
  'ремикс', 'кавер', 'караоке', 'минус', 'минусовка', 'концерт', 'живой', 'акустика', 'акустическая', 'реакция', 'разбор',
]

export const plain = (s: string) =>
  s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const words = (s: string) => plain(s).split(' ')
/** The version words in a title, in a fixed order, so two titles can be compared. */
export const versions = (title: string) => {
  const found = new Set(words(title))
  return VERSIONS.filter((v) => found.has(v)).join(' ')
}

/** The bare title: no guests, remaster years or "official video" notes. Version notes stay. */
export function plainTitle(title: string) {
  const short = title
    .replace(/[([]([^)\]]*)[)\]]/g, (whole, note: string) =>
      !versions(note) && /^\s*(feat|ft|with|prod|official|lyric|audio|video|explicit|clip|клип|при уч)|remaster|ремастер/i.test(note)
        ? ' ' : whole)
    .replace(/\s(feat|ft)\.?\s[^([]*/i, ' ')
    .replace(/\s-\s[^-]*(remaster|ремастер)[^-]*$/i, '')
  return plain(short) || plain(title)
}

/** The full credit and each artist in it. */
export function artistNames(credit: string) {
  const parts = credit.split(/\s*[,;/&]\s*|\s+(?:feat\.?|ft\.?|x|vs\.?)\s+/i)
  return [...new Set([credit, ...parts].map(plain))].filter(Boolean)
}

export function sameArtist(a: string, b: string) {
  const names = new Set(artistNames(a))
  return artistNames(b).some((n) => names.has(n))
}

/** The recording's length at two sources may differ by a fade or a pause. */
const MAX_GAP = 12

export interface Song { artist: string; title: string; duration: number }
export const sameRecording = (a: Song, b: Song) =>
  sameArtist(a.artist, b.artist) &&
  plainTitle(a.title) === plainTitle(b.title) &&
  versions(a.title) === versions(b.title) &&
  Math.abs(a.duration - b.duration) <= MAX_GAP

export interface Video { id: string; title: string; channel: string; seconds: number }

/** The video that is this very recording, or null when none is close enough to trust. */
export function pickVideo(song: { artist: string; title: string; duration: number }, videos: Video[]): Video | null {
  const title = ` ${plainTitle(song.title)} `
  let best: Video | null = null
  let bestScore = -Infinity
  for (const video of videos) {
    const gap = Math.abs(video.seconds - song.duration)
    const text = ` ${plain(video.title)} `
    const credit = ` ${plain(video.channel)} ${text}`
    if (gap > MAX_GAP || !text.includes(title)) continue
    if (!artistNames(song.artist).some((n) => credit.includes(` ${n} `) || credit.replaceAll(' ', '').includes(n.replaceAll(' ', '')))) continue
    if (versions(video.title) !== versions(song.title)) continue
    // "Artist - Topic" channels hold the label's own upload of the exact recording.
    const score = (/ - Topic$/.test(video.channel) ? 8 : /official|официальн/i.test(video.title) ? 2 : 0) - gap
    if (score > bestScore) [best, bestScore] = [video, score]
  }
  return best
}

const squash = (s: string) => plain(s).replaceAll(' ', '')
/** Uploads that are not the clip, though they carry its name. */
const NOT_CLIP = /\b(audio|lyrics?|visuali[sz]er|teaser|trailer|making of|behind the scenes|shorts?)\b|аудио|текст|тизер|трейлер|съ[её]мк/i
export const isClipTitle = (title: string) => CLIP.test(title)
const CLIP = /\b(official (music |hd |4k )?video|music video|video ?clip|mv|m\/v)\b|клип|официальное видео/i

/** The song's music video, or null. Its length may differ from the recording's: clips have intros and scenes. */
export function pickClip(song: Song, videos: Video[]): Video | null {
  const title = ` ${plainTitle(song.title)} `
  const names = artistNames(song.artist).map(squash)
  let best: Video | null = null
  let bestScore = 0
  for (const video of videos) {
    const gap = Math.abs(video.seconds - song.duration)
    if (gap > 150 || / - Topic$/.test(video.channel) || (NOT_CLIP.test(video.title) && !NOT_CLIP.test(song.title))) continue
    if (!` ${plain(video.title)} `.includes(title) || versions(video.title) !== versions(song.title)) continue
    const own = names.includes(squash(video.channel).replace(/(vevo|official|music)$/, ''))
    const marked = CLIP.test(video.title)
    // Someone else's upload needs both the artist's name and a word that says it is the clip.
    if (!own && !(marked && names.some((n) => squash(video.title).includes(n)))) continue
    const score = (own ? 4 : 0) + (marked ? 3 : 0) - gap / 100
    if (score > bestScore) [best, bestScore] = [video, score]
  }
  return best
}
