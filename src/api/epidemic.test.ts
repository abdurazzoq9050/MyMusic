import { beforeEach, expect, it, vi } from 'vitest'

const raw = (id: string) => ({ id, title: id, mainArtists: ['A'], featuredArtists: ['B'], length: 178, images: { default: 'd.jpg', M: 'm.jpg' } })
let answer: (url: URL) => Response
const calls: { url: URL; auth: string }[] = []
const stored = new Map<string, string>()

async function source() {
  vi.resetModules()
  return (await import('./epidemic')).epidemic
}
beforeEach(() => {
  calls.length = 0
  stored.clear()
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) })
  vi.stubGlobal('fetch', async (url: string, init: { headers: { Authorization: string } }) => {
    calls.push({ url: new URL(url), auth: init.headers.Authorization })
    return answer(new URL(url))
  })
})

it('keeps a key only after the source has accepted it', async () => {
  const epidemic = await source()
  answer = () => new Response('', { status: 401 })
  await expect(epidemic.connect('bad')).rejects.toThrow('не принял ключ')
  expect([epidemic.connected.value, stored.size]).toEqual([false, 0])
  answer = () => Response.json({ collections: [] })
  await epidemic.connect('good')
  expect([epidemic.connected.value, calls[1]!.auth]).toEqual([true, 'Bearer good'])
  expect((await source()).connected.value).toBe(true)
  epidemic.disconnect()
  expect((await source()).connected.value).toBe(false)
})
it('sends nothing without a key', async () => {
  await expect((await source()).search('a')).rejects.toThrow('Добавьте ключ')
  expect(calls).toEqual([])
})
it('maps tracks and loads every page of a collection', async () => {
  stored.set('razzmuzz:epidemic-key', '"k"')
  answer = (url) => Response.json({ id: 'c', name: 'C', availableTracks: 250, tracks: [raw(`t${url.searchParams.get('offset')}`)] })
  const tracks = await (await source()).collectionTracks('es-c')
  expect(tracks.map((t) => t.id)).toEqual(['es-t0', 'es-t100', 'es-t200'])
  expect(tracks[0]).toMatchObject({ kind: 'track', artist: 'A, B', duration: 178, art: ['m.jpg', 'd.jpg'], streamUrl: '' })
  expect(calls[0]!.url.pathname).toBe('/v0/collections/c')
})
