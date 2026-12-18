import { describe, expect, it } from 'vitest'
import { nextIndex, removeAt, shuffleAround } from './queue'
import { mix, topGenres } from './wave'
import { imageUrls, toTracks, type RawTrack } from '@/api/audius'
import { toPreviews } from '@/api/deezer'
import type { Track } from '@/api'

const track = (id: string, extra: Partial<Track> = {}): Track => ({
  kind: 'track', id, title: id, artist: id, artistId: id, art: [], duration: 200,
  genre: 'Jazz', mood: '', plays: 0, streamUrl: '', ...extra,
})

describe('queue', () => {
  it('moves forward, then stops or wraps at the end', () => {
    expect(nextIndex(3, 0, 'off', true)).toBe(1)
    expect(nextIndex(3, 2, 'off', true)).toBe(-1)
    expect(nextIndex(3, 2, 'all', true)).toBe(0)
    expect(nextIndex(0, -1, 'all', false)).toBe(-1)
  })
  it('repeats one track when it ends, but lets the user skip it', () => {
    expect(nextIndex(3, 1, 'one', true)).toBe(1)
    expect(nextIndex(3, 1, 'one', false)).toBe(2)
  })
  it('shuffles around the current track without losing any', () => {
    const out = shuffleAround(['a', 'b', 'c', 'd'], 2)
    expect(out[0]).toBe('c')
    expect([...out].sort()).toEqual(['a', 'b', 'c', 'd'])
  })
  it('keeps pointing at the current track after a removal', () => {
    expect(removeAt(['a', 'b', 'c'], 2, 0)).toEqual({ list: ['b', 'c'], index: 1 })
    expect(removeAt(['a', 'b', 'c'], 0, 2)).toEqual({ list: ['a', 'b'], index: 0 })
  })
})

describe('wave', () => {
  it('skips heard, duplicate and very long tracks and limits each artist', () => {
    const pool = [
      track('heard'), track('a'), track('a'), track('set', { duration: 3600 }),
      ...['1', '2', '3'].map((id) => track(id, { artist: 'same' })),
    ]
    const ids = mix(pool, new Set(['heard']), 10).map((t) => t.id)
    expect(ids).toHaveLength(3)
    expect(ids).toContain('a')
    expect(ids).not.toContain('heard')
  })
  it('weighs likes above plays when ranking genres', () => {
    const history = [track('1', { genre: 'Rock' }), track('2', { genre: 'Rock' })]
    expect(topGenres([track('3')], history)).toEqual(['Jazz', 'Rock'])
  })
})

describe('deezer mapping', () => {
  it('drops tracks without a preview and repeated releases', () => {
    const artist = { id: 7, name: 'Кино' }
    const song = { id: 1, title: 'Группа крови', preview: 'x', artist }
    const out = toPreviews([song, { ...song, id: 2 }, { ...song, id: 3, title: 'Б', preview: '' }])
    expect(out.map((t) => [t.id, t.artistId, t.kind])).toEqual([['dz-1', 'dz-7', 'preview']])
  })
})

describe('audius mapping', () => {
  it('drops tracks that cannot be streamed freely', () => {
    const raw: RawTrack = { id: 'x', title: ' Song ', duration: 10 }
    const out = toTracks([raw, { ...raw, is_stream_gated: true }, { ...raw, is_streamable: false }])
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ title: 'Song', artist: 'Неизвестный артист' })
  })
  it('lists mirrors after the main image', () => {
    expect(imageUrls({ big: 'https://a.io/content/1.jpg', mirrors: ['https://b.io'] }, 'big')).toEqual([
      'https://a.io/content/1.jpg', 'https://b.io/content/1.jpg',
    ])
    expect(imageUrls(null, 'big')).toEqual([])
  })
})
