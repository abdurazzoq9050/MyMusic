import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Track } from '@/api'

/** Stands in for both the audio element and ExoPlayer. */
class FakePlayer extends EventTarget {
  src = ''
  currentTime = 0
  duration = NaN
  error = null
  loaded: [string, number][] = []
  released = 0
  load(url: string, _headers: object, position = 0) { this.loaded.push([url, position]) }
  release() { this.released++ }
  pause() {}
  async play() { this.emit('playing') }
  emit(name: string) { this.dispatchEvent(new Event(name)) }
}
let element: FakePlayer
let exo: FakePlayer
let tube: FakePlayer
const findVideo = vi.fn()
const source = { resolveStream: vi.fn(), refreshStream: vi.fn(), giveUp: vi.fn(), cancelResolution: vi.fn() }
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@/audioSource', () => source)
vi.mock('@/streamPlayer', () => ({ StreamPlayer: function () { return exo } }))
vi.mock('@/api', () => ({ ApiError: class extends Error {}, isDeezer: () => true, isYouTube: () => false, isEpidemic: (id: string) => id.startsWith('es-'), music: { previewUrl: async () => 'preview.mp3', radio: {}, clips: { available: { value: true }, find: findVideo } } }))
vi.mock('@/videoPlayer', () => ({ VideoPlayer: function () { return tube } }))
vi.mock('./files', () => ({ useFiles: () => ({ ready: Promise.resolve(), match: () => undefined, audio: async () => undefined }) }))
vi.mock('./library', () => ({ useLibrary: () => ({ remember() {}, history: [], liked: [], artists: [] }) }))
vi.mock('./wave', () => ({ MOODS: [], loadWave: vi.fn() }))

const track = (id: string, kind: Track['kind'] = 'preview') => ({ id, kind, title: id, artist: 'a', art: [], duration: 30, streamUrl: '' }) as unknown as Track
const stream = (url: string) => ({ url, headers: {}, duration: 270, source: 'archive.org' })
const settle = () => new Promise((done) => setTimeout(done, 5))

async function player() {
  vi.resetModules()
  setActivePinia(createPinia())
  return (await import('./player')).usePlayer()
}
beforeEach(() => {
  vi.resetAllMocks()
  element = new FakePlayer()
  exo = new FakePlayer()
  findVideo.mockResolvedValue('')
  tube = new FakePlayer()
  vi.stubGlobal('Audio', function () { return element })
  vi.stubGlobal('navigator', {})
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
})

it('streams the full version through ExoPlayer when there is one', async () => {
  source.resolveStream.mockResolvedValue(stream('full'))
  const p = await player()
  p.play([track('dz-1')])
  await settle()
  expect(exo.loaded).toEqual([['full', 0]])
  expect([p.playing, p.duration, p.stream?.url, element.src]).toEqual([true, 270, 'full', ''])
})
it('plays the preview when there is none, and frees ExoPlayer', async () => {
  source.resolveStream.mockResolvedValueOnce(stream('full')).mockResolvedValue(null)
  const p = await player()
  p.play([track('dz-1'), track('dz-2')])
  await settle()
  p.next()
  await settle()
  expect([element.src, p.stream, exo.released]).toEqual(['preview.mp3', null, 1])
})
it('renews an expired address and goes on from the same place, once', async () => {
  source.resolveStream.mockResolvedValue(stream('old'))
  source.refreshStream.mockResolvedValue(stream('new'))
  const p = await player()
  p.play([track('link-1', 'external')])
  await settle()
  exo.currentTime = 100
  exo.emit('timeupdate')
  exo.emit('error')
  await settle()
  expect(exo.loaded).toEqual([['old', 0], ['new', 100]])
  expect(p.playing).toBe(true)
  exo.emit('error')
  await settle()
  expect(source.refreshStream).toHaveBeenCalledTimes(1)
  expect(p.playing).toBe(false)
})
it('falls back to the preview when the stream is gone for good', async () => {
  source.resolveStream.mockResolvedValueOnce(stream('old')).mockResolvedValue(null)
  source.refreshStream.mockResolvedValue(null)
  const p = await player()
  p.play([track('dz-1')])
  await settle()
  exo.emit('error')
  await settle()
  expect(source.giveUp).toHaveBeenCalled()
  expect([element.src, p.playing]).toEqual(['preview.mp3', true])
})
it('streams an Epidemic Sound track, and stops with the reason when the key is refused', async () => {
  const { ApiError } = await import('@/api')
  source.resolveStream.mockResolvedValueOnce(stream('a.m3u8')).mockRejectedValue(new ApiError('no key'))
  const p = await player()
  p.play([track('es-1', 'track'), track('es-2', 'track'), track('es-3', 'track')])
  await settle()
  expect([exo.loaded, p.playing]).toEqual([[['a.m3u8', 0]], true])
  p.next()
  await settle()
  expect([p.index, p.buffering, source.resolveStream.mock.calls.length]).toEqual([1, false, 2])
})

it('plays whole songs from YouTube and the preview where YouTube refuses', async () => {
  source.resolveStream.mockResolvedValue(null)
  findVideo.mockImplementation(async (t: Track, what: string) => (what === 'id' ? `song ${t.id}` : ''))
  const p = await player()
  p.play([track('dz-1'), track('dz-2')])
  await settle()
  expect([p.video, p.playing, tube.loaded.map(([id]) => id)]).toEqual(['song dz-1', true, ['song dz-1']])
  tube.emit('ended')
  await settle()
  expect([p.current?.id, tube.loaded.length]).toEqual(['dz-2', 2])
  tube.emit('error')
  await settle()
  expect([p.current?.id, p.video, element.src, tube.released]).toEqual(['dz-2', '', 'preview.mp3', 1])
  p.setWhole(false)
  p.jump(0)
  await settle()
  expect([p.video, p.playing]).toEqual(['', true])
})
it('switches between the song and its clip, and keeps the song where there is no clip', async () => {
  source.resolveStream.mockResolvedValue(null)
  findVideo.mockImplementation(async (t: Track, what: string) => (what === 'id' ? `song ${t.id}` : t.id === 'dz-2' ? '' : `clip ${t.id}`))
  const p = await player()
  p.play([track('dz-1'), track('dz-2'), track('dz-3')])
  await settle()
  expect([p.video, p.isClip]).toEqual(['song dz-1', false])
  await p.setClip(true)
  await settle()
  expect([p.video, p.isClip, p.playing]).toEqual(['clip dz-1', true, true])
  p.next()
  await settle()
  expect([p.video, p.isClip]).toEqual(['song dz-2', false])
  p.next()
  await settle()
  expect([p.video, p.isClip]).toEqual(['clip dz-3', true])
  tube.emit('error')
  await settle()
  expect([p.video, p.isClip]).toEqual(['song dz-3', false])
})
it('plays a track from YouTube at once, and its other version only on request', async () => {
  findVideo.mockImplementation(async (t: Track, what: string) => `${what} ${t.id}`)
  const p = await player()
  p.play([{ ...track('yt-1', 'video'), clip: true }, track('yt-2', 'video')])
  await settle()
  expect([p.video, p.isClip, source.resolveStream.mock.calls.length, findVideo.mock.calls.length]).toEqual(['clip yt-1', true, 0, 1])
  await p.setClip(false)
  await settle()
  expect([p.video, p.isClip]).toEqual(['id yt-1', false])
  p.next()
  await settle()
  expect([p.video, p.isClip]).toEqual(['id yt-2', false])
  tube.emit('error')
  await settle()
  expect(p.buffering).toBe(false)
})
