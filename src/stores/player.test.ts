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
const source = { resolveStream: vi.fn(), refreshStream: vi.fn(), giveUp: vi.fn(), cancelResolution: vi.fn() }
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true } }))
vi.mock('@/audioSource', () => source)
vi.mock('@/streamPlayer', () => ({ StreamPlayer: function () { return exo } }))
vi.mock('@/api', () => ({ isDeezer: () => true, music: { previewUrl: async () => 'preview.mp3', radio: {} } }))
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
