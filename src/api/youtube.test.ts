import { afterEach, expect, it, vi } from 'vitest'
import type { Track } from './types'

vi.mock('./deezer', () => ({ isDeezer: () => true, deezer: { song: async () => ({ artist: 'The Band', title: 'Song', duration: 200 }) } }))
const track = { id: 'dz-1', artist: 'The Band', title: 'Song' } as Track

async function lookUp(key: string, seconds: number, ok = true) {
  vi.resetModules()
  vi.stubEnv('VITE_YOUTUBE_KEY', key)
  const fetched = vi.fn(async (url: string) => ({
    ok,
    status: ok ? 200 : 403,
    json: async () => url.includes('/search')
      ? { items: [{ id: { videoId: 'abc' } }] }
      : { items: [{ id: 'abc', snippet: { title: 'Song', channelTitle: 'The Band - Topic' }, contentDetails: { duration: `PT${Math.floor(seconds / 60)}M${seconds % 60}S` } }] },
  }))
  vi.stubGlobal('fetch', fetched)
  const { youtubeUrl } = await import('./youtube')
  return { url: await youtubeUrl(track), calls: fetched.mock.calls.length }
}
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
const SEARCH = 'https://www.youtube.com/results?search_query=The%20Band%20Song'

it('links to the very video when the length agrees', async () => {
  expect((await lookUp('key', 201)).url).toBe('https://www.youtube.com/watch?v=abc')
})
it('falls back to the search page when unsure, refused or without a key', async () => {
  expect((await lookUp('key', 300)).url).toBe(SEARCH)
  expect((await lookUp('key', 200, false)).url).toBe(SEARCH)
  expect(await lookUp('', 200)).toEqual({ url: SEARCH, calls: 0 })
})
it('reads ISO lengths', async () => {
  const { isoSeconds } = await import('./youtube')
  expect([isoSeconds('PT3M46S'), isoSeconds('PT1H2S'), isoSeconds('P0D')]).toEqual([226, 3602, 0])
})
it('finds the track and its music video with one search, and remembers both', async () => {
  const stored = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) })
  const { calls } = await lookUp('key', 200)
  const fetched = fetch as unknown as ReturnType<typeof vi.fn>
  const { clips } = await import('./youtube')
  expect(await clips.find(track)).toBe('')
  expect([calls, fetched.mock.calls.length]).toEqual([2, 2])
})
