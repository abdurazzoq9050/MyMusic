import { beforeEach, expect, it, vi } from 'vitest'
import type { Track } from './api'

const native = { getStreamUrl: vi.fn(), cancelResolution: vi.fn(async () => {}) }
const api = { song: vi.fn(), verifiedTracks: vi.fn(), epidemic: { stream: vi.fn() } }
vi.mock('@capacitor/core', () => ({ registerPlugin: () => native, Capacitor: { isNativePlatform: () => true } }))
vi.mock('./api', () => ({ music: api, ApiError: class extends Error {}, isEpidemic: (id: string) => id.startsWith('es-') }))

const song = { artist: 'ProleteR', title: 'April Showers', duration: 276 }
const track = { id: 'dz-1', kind: 'preview' } as Track
const audiusHit = { ...song, streamUrl: 'https://audius/stream', page: 'https://audius.co/p' }
const archiveStream = { url: 'https://archive.org/download/a.mp3', page: 'x', source: 'archive.org' }
let files: object[]

async function resolver() {
  vi.resetModules()
  return import('./audioSource')
}
beforeEach(() => {
  vi.resetAllMocks()
  api.song.mockResolvedValue(song)
  api.verifiedTracks.mockResolvedValue([])
  native.getStreamUrl.mockResolvedValue(archiveStream)
  files = [{ name: '01 April.mp3', original: '01 April.flac', title: 'April Showers', length: '04:29', artist: 'ProleteR' }, { name: '01 April.flac' }]
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(
    url.includes('advancedsearch') ? { response: { docs: [{ identifier: 'DWK123' }] } } : { metadata: { creator: 'ProleteR' }, files },
  )))
})

it('streams a verified artist\'s own upload', async () => {
  api.verifiedTracks.mockResolvedValue([audiusHit])
  expect(await (await resolver()).resolveStream(track)).toMatchObject({ source: 'Audius', url: 'https://audius/stream' })
})
it('sends a matching archive.org track to the license check under its original name', async () => {
  expect(await (await resolver()).resolveStream(track)).toBe(archiveStream)
  expect(native.getStreamUrl).toHaveBeenCalledWith({ page: 'https://archive.org/details/DWK123/01%20April.flac' })
})
it('finds nothing for another version, length or artist', async () => {
  for (const change of [{ title: 'April Showers (Live)' }, { length: '02:00' }, { artist: 'Someone' }]) {
    files = [{ name: 'a.mp3', title: 'April Showers', length: '269', artist: 'ProleteR', ...change }]
    expect(await (await resolver()).resolveStream(track)).toBeNull()
  }
  expect(native.getStreamUrl).not.toHaveBeenCalled()
})
it('remembers an answer, but not a failure, and looks again on refresh', async () => {
  const { refreshStream, resolveStream } = await resolver()
  native.getStreamUrl.mockRejectedValueOnce({ code: 'NETWORK' })
  await expect(resolveStream(track)).rejects.toThrow()
  expect(await resolveStream(track)).toBe(archiveStream)
  await resolveStream(track)
  expect(native.getStreamUrl).toHaveBeenCalledTimes(2)
  await refreshStream(track)
  expect(native.getStreamUrl).toHaveBeenCalledTimes(3)
})
it('takes only verified, open Audius tracks', async () => {
  const { verified } = await vi.importActual<typeof import('./api/audius')>('./api/audius')
  const raw = (id: string, user: object, more = {}) => ({ id, title: id, duration: 1, user: { id: 'u', name: 'n', handle: 'h', ...user }, ...more })
  expect(verified([raw('own', { is_verified: true }), raw('reupload', { is_verified: false }), raw('paid', { is_verified: true }, { is_stream_gated: true })]).map((t) => t.id)).toEqual(['own'])
})
it('asks Epidemic Sound for an address only when the last one has expired', async () => {
  const { resolveStream } = await resolver()
  const own = { id: 'es-1', kind: 'track', title: 't', artist: 'a', duration: 180 } as Track
  api.epidemic.stream.mockResolvedValue({ url: 'a.m3u8', page: 'p', expires: Date.now() + 3 * 3600_000 })
  expect(await resolveStream(own)).toMatchObject({ url: 'a.m3u8', source: 'Epidemic Sound', duration: 180 })
  vi.useFakeTimers({ now: Date.now() + 2 * 3600_000 })
  try {
    await resolveStream(own)
    expect(api.epidemic.stream).toHaveBeenCalledTimes(1)
    vi.setSystemTime(Date.now() + 3600_000)
    await resolveStream(own)
    expect(api.epidemic.stream).toHaveBeenCalledTimes(2)
  } finally {
    vi.useRealTimers()
  }
})
