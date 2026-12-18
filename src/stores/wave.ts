import { music, type Track } from '@/api'
import { shuffled } from './queue'
import { load, save } from './storage'

export interface Mood {
  id: string
  label: string
  /** Audius mood tag. Empty means "follow my taste". */
  tag: string
}
export const MOODS: Mood[] = [
  { id: 'taste', label: 'По вкусу', tag: '' },
  { id: 'energy', label: 'Бодрое', tag: 'Energizing' },
  { id: 'calm', label: 'Спокойное', tag: 'Peaceful' },
  { id: 'happy', label: 'Весёлое', tag: 'Upbeat' },
  { id: 'romantic', label: 'Романтичное', tag: 'Romantic' },
  { id: 'sad', label: 'Грустное', tag: 'Melancholy' },
  { id: 'fierce', label: 'Жёсткое', tag: 'Aggressive' },
]

/** Favourite genres, strongest first. A like counts as three plays. */
export function topGenres(liked: Track[], history: Track[], count = 3): string[] {
  const score = new Map<string, number>()
  const add = (t: Track, n: number) => {
    if (t.kind === 'track' && t.genre) score.set(t.genre, (score.get(t.genre) ?? 0) + n)
  }
  liked.forEach((t) => add(t, 3))
  history.forEach((t) => add(t, 1))
  return [...score].sort((a, b) => b[1] - a[1]).slice(0, count).map(([g]) => g)
}

/** Random pick without repeats, skipping heard tracks, at most two per artist. */
export function mix(pool: Track[], heard: Set<string>, count: number, random = Math.random) {
  const seen = new Set(heard)
  const perArtist = new Map<string, number>()
  const out: Track[] = []
  for (const track of shuffled(pool, random)) {
    const used = perArtist.get(track.artist) ?? 0
    // Skip jingles and hour-long DJ sets: a wave should keep moving.
    if (seen.has(track.id) || used >= 2 || track.duration < 45 || track.duration > 720) continue
    seen.add(track.id)
    perArtist.set(track.artist, used + 1)
    out.push(track)
    if (out.length === count) break
  }
  return out
}

interface Taste { liked: Track[]; history: Track[]; artistIds: string[] }

/** Tracks already fetched for each mood, kept on the phone so a wave starts at once. */
const pools = load<Record<string, Track[]>>('pools', {})

/** Fetches more tracks into the mood's pool. Resolves as soon as the first answer is in. */
function refill(mood: Mood, taste: Taste): Promise<void> {
  const genres = topGenres(taste.liked, taste.history)
  // Audius sends long lists slowly, so ask for several short ones.
  const requests: Promise<Track[]>[] = mood.tag
    ? [undefined, ...genres].map((genre) =>
        music.searchTracks('', { mood: mood.tag, genre, limit: 30, sort_method: 'popular' }),
      )
    : [
        music.trending({ limit: 30 }),
        ...genres.map((genre) => music.trending({ genre, time: 'month', limit: 30 })),
        ...shuffled(taste.artistIds).slice(0, 2).map((id) => music.artistTracks(id, 15)),
      ]
  return Promise.any(
    requests.map(async (request) => {
      const tracks = await request
      if (!tracks.length) throw new Error('empty')
      const all = [...tracks, ...(pools[mood.id] ?? [])]
      pools[mood.id] = [...new Map(all.map((t) => [t.id, t])).values()].slice(0, 200)
      save('pools', pools)
    }),
  )
}

export async function loadWave(mood: Mood, taste: Taste, heard: Set<string>): Promise<Track[]> {
  const pick = (skip: Set<string>) => mix(pools[mood.id] ?? [], skip, 20)
  const more = refill(mood, taste).catch(() => {})
  let tracks = pick(heard)
  if (tracks.length < 5) {
    await more
    tracks = pick(heard)
  }
  // Everything was heard already: start over rather than stop.
  if (!tracks.length) tracks = pick(new Set())
  if (!tracks.length) {
    throw new Error('Волна не загрузилась. Проверьте интернет и попробуйте ещё раз.')
  }
  return tracks
}
