import { describe, expect, it } from 'vitest'
import { pickClip, pickVideo, plainTitle, sameArtist, versions } from './match'

describe('plainTitle', () => {
  it('drops guests, remaster and video notes', () => {
    expect(plainTitle('Song (feat. Someone)')).toBe('song')
    expect(plainTitle('Song ft. Someone')).toBe('song')
    expect(plainTitle('Song - 2011 Remaster')).toBe('song')
    expect(plainTitle('Song [Official Video]')).toBe('song')
  })
  it('keeps versions apart', () => {
    expect(plainTitle('Song (Night Remix)')).toBe('song night remix')
    expect(plainTitle('Song (Official Live Video)')).not.toBe('song')
  })
  it('treats ё and е alike', () => expect(plainTitle('Ёлка')).toBe(plainTitle('Елка')))
})

it('sameArtist matches one name of a joint credit', () => {
  expect(sameArtist('AC/DC', 'ac/dc')).toBe(true)
  expect(sameArtist('Miyagi', 'Miyagi & Andy Panda')).toBe(true)
  expect(sameArtist('Miyagi', 'Andy')).toBe(false)
})

it('versions finds whole words only', () => {
  expect(versions('Alive')).toBe('')
  expect(versions('Song (Live)')).toBe('live')
})

describe('pickVideo', () => {
  const song = { artist: 'The Band', title: 'Song', duration: 200 }
  const video = (id: string, title: string, channel: string, seconds: number) => ({ id, title, channel, seconds })
  it('prefers the label upload of the exact recording', () => {
    const list = [video('a', 'The Band - Song (Official Video)', 'TheBandVEVO', 204), video('b', 'Song', 'The Band - Topic', 200)]
    expect(pickVideo(song, list)?.id).toBe('b')
  })
  it('rejects other versions, artists and lengths', () => {
    expect(pickVideo(song, [
      video('a', 'The Band - Song (Live)', 'The Band', 200),
      video('b', 'Song', 'Another Act - Topic', 200),
      video('c', 'The Band - Song', 'The Band', 260),
      video('d', 'The Band - Song slowed reverb', 'fan', 205),
    ])).toBeNull()
  })
  it('finds a remix when a remix is asked for', () => {
    const list = [video('a', 'Song', 'The Band - Topic', 200), video('b', 'Song (Night Remix)', 'The Band - Topic', 201)]
    expect(pickVideo({ ...song, title: 'Song (Night Remix)' }, list)?.id).toBe('b')
  })
})

it('picks the music video and nothing that only looks like it', () => {
  const song = { artist: 'The Weeknd', title: 'Blinding Lights', duration: 200 }
  const video = (id: string, title: string, channel = 'The Weeknd', seconds = 263) => ({ id, title, channel, seconds })
  const clip = video('clip', 'The Weeknd - Blinding Lights (Official Video)', 'TheWeekndVEVO')
  const others = [
    video('topic', 'Blinding Lights', 'The Weeknd - Topic', 200),
    video('audio', 'The Weeknd - Blinding Lights (Official Audio)'),
    video('lyrics', 'Blinding Lights (Lyrics)'),
    video('live', 'Blinding Lights (Live)'),
    video('fan', 'The Weeknd - Blinding Lights', 'Some Fan'),
    video('song', 'The Weeknd - Save Your Tears (Official Music Video)'),
    video('long', 'The Weeknd - Blinding Lights (Official Video) 1 hour', 'The Weeknd', 3600),
  ]
  expect(pickClip(song, others)).toBeNull()
  expect(pickClip(song, [...others, clip])?.id).toBe('clip')
  const kino = { artist: 'Кино', title: 'Группа крови', duration: 285 }
  expect(pickClip(kino, [video('ru', 'КИНО - Группа крови (клип)', 'Лейбл', 290)])?.id).toBe('ru')
})
