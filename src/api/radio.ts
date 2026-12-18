import { getJson } from './http'
import type { Country, Track } from './types'

const BASES = ['de1', 'de2', 'fi1', 'all'].map((h) => `https://${h}.api.radio-browser.info/json`)

interface RawStation {
  stationuuid: string
  name: string
  url_resolved: string
  favicon: string
  tags: string
  countrycode: string
  clickcount: number
  hls: number
}

const regions = new Intl.DisplayNames(['ru'], { type: 'region' })
function countryName(code: string) {
  try {
    return regions.of(code) ?? code
  } catch {
    return code
  }
}

const toStation = (s: RawStation): Track => ({
  kind: 'station',
  id: s.stationuuid,
  title: s.name.trim(),
  artist: countryName(s.countrycode) || 'Прямой эфир',
  artistId: null,
  art: s.favicon.startsWith('https://') ? [s.favicon] : [],
  duration: 0,
  genre: s.tags.split(',').filter(Boolean).slice(0, 2).join(', '),
  mood: '',
  plays: s.clickcount,
  streamUrl: s.url_resolved,
})

export const radio = {
  async stations(o: { name?: string; country?: string; tag?: string; limit?: number } = {}) {
    const raw = await getJson<RawStation[]>(BASES, '/stations/search', {
      name: o.name,
      countrycode: o.country,
      tag: o.tag,
      limit: o.limit ?? 60,
      hidebroken: true,
      is_https: true,
      order: 'clickcount',
      reverse: true,
    })
    // Most browsers cannot play HLS in a plain audio element.
    return raw.filter((s) => !s.hls && s.url_resolved.startsWith('https://')).map(toStation)
  },
  async countries(): Promise<Country[]> {
    const raw = await getJson<{ name: string; stationcount: number }[]>(BASES, '/countrycodes')
    return raw
      .filter((c) => /^[A-Z]{2}$/.test(c.name))
      .map((c) => ({ code: c.name, name: countryName(c.name), stations: c.stationcount }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  },
  /** Radio Browser ranks stations by plays, and asks apps to report them. */
  reportPlay: (id: string) => void getJson(BASES, `/url/${id}`).catch(() => {}),
}
