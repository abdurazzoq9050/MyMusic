import { afterEach, expect, it, vi } from 'vitest'

vi.mock('./deezer', () => ({ isDeezer: () => false, deezer: {} }))
const video = (id: string, title: string, channel: string, duration = 'PT3M', more = {}) => ({
  id, snippet: { title, channelTitle: channel, channelId: `c-${channel}`, categoryId: '10', thumbnails: {}, description: '', ...more },
  contentDetails: { duration }, status: { embeddable: true }, statistics: { viewCount: '5' },
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('tells the artist from the title', async () => {
  const { readTitle } = await import('./youtubeMusic')
  expect(readTitle('Queen – Bohemian Rhapsody (Official Video Remastered)', 'Queen Official')).toEqual({ artist: 'Queen', title: 'Bohemian Rhapsody' })
  expect(readTitle('Non-Stop (Live)', 'Queen - Topic')).toEqual({ artist: 'Queen', title: 'Non-Stop (Live)' })
  expect(readTitle('Кольщик [клип]', 'КругVEVO')).toEqual({ artist: 'Круг', title: 'Кольщик' })
  expect(readTitle('Song - Band', 'BandVEVO')).toEqual({ artist: 'Band', title: 'Song' })
})
it('keeps only songs that may be played here', async () => {
  const { toTracks } = await import('./youtubeMusic')
  const tracks = toTracks([
    video('a', 'Band - Song (Official Video)', 'BandVEVO'), video('b', 'Band - Other', 'Some Label'),
    video('c', 'Short', 'Band', 'PT20S'), video('d', 'Mix', 'Band', 'PT2H'), video('e', 'Game', 'Band', 'PT3M', { categoryId: '20' }),
    { ...video('f', 'Closed', 'Band'), status: { embeddable: false } },
  ])
  expect(tracks.map((t) => [t.id, t.artistId, t.clip])).toEqual([['yt-a', 'ytc-c-BandVEVO', true], ['yt-b', null, false]])
})
it('finds songs, artists and albums with one search, and remembers them', async () => {
  const stored = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) })
  vi.stubEnv('VITE_YOUTUBE_KEY', 'key')
  const channel = (id: string, title: string, subscriberCount: string) =>
    ({ id, snippet: { title, description: '', thumbnails: {} }, statistics: { subscriberCount }, contentDetails: { relatedPlaylists: {} } })
  const list = (id: string, title: string) =>
    ({ id, snippet: { title, description: '', channelId: 'x', channelTitle: 'Band - Topic', thumbnails: {} }, contentDetails: { itemCount: 9 } })
  const answers: Record<string, unknown[]> = {
    search: [{ id: { videoId: 'a' } }, { id: { channelId: 'fan' } }, { id: { playlistId: 'PL1' } }, { id: { playlistId: 'OLAK5uy_1' } }],
    videos: [video('a', 'Song', 'Band - Topic')],
    channels: [channel('fan', 'Cooking', '900'), channel('c-Band - Topic', 'Band - Topic', '1')],
    playlists: [list('PL1', 'My mix'), list('OLAK5uy_1', 'Album - First')],
  }
  const fetched = vi.fn(async (url: string) => ({ ok: true, json: async () => ({ items: answers[new URL(url).pathname.split('/').at(-1)!] }) }))
  vi.stubGlobal('fetch', fetched)
  const { youtubeMusic } = await import('./youtubeMusic')
  const hits = await youtubeMusic.search('band')
  expect([hits.tracks.map((t) => t.title), hits.artists.map((a) => a.name), hits.albums.map((a) => a.title)])
    .toEqual([['Song'], ['Band', 'Cooking'], ['First', 'My mix']])
  const calls = fetched.mock.calls.length
  await youtubeMusic.search('Band ')
  expect([calls, fetched.mock.calls.length]).toEqual([4, 4])
})
