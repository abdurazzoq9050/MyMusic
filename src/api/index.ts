/**
 * The app's single music API. None of the sources needs a key.
 *   Deezer         nearly all released music, as 30-second previews
 *   Audius         full-length tracks by independent artists
 *   Radio Browser  live stations worldwide (music.radio)
 * Artist and album calls go to the source that issued the ID.
 * To add a source, map its data to the types in ./types.
 */
import { audius } from './audius'
import { deezer, isDeezer } from './deezer'
import { radio } from './radio'
import type { Track } from './types'
import { youtubeUrl } from './youtube'

const from = (id: string) => (isDeezer(id) ? deezer : audius)

export const music = {
  ...audius,
  radio,
  searchHits: deezer.searchHits,
  searchHitArtists: deezer.searchHitArtists,
  searchHitAlbums: deezer.searchHitAlbums,
  hits: deezer.hits,
  hitAlbums: deezer.hitAlbums,
  previewUrl: deezer.previewUrl,
  deezerUrl: deezer.deezerUrl,
  youtubeUrl,
  song: deezer.song,

  artist: (id: string) => from(id).artist(id),
  artistTracks: (id: string, limit = 50) => from(id).artistTracks(id, limit),
  artistAlbums: (id: string) => from(id).artistAlbums(id),
  artistPlaylists: async (id: string) => (isDeezer(id) ? [] : audius.artistPlaylists(id)),
  relatedArtists: (id: string) => from(id).relatedArtists(id),
  collection: (id: string) => from(id).collection(id),
  collectionTracks: (id: string) => from(id).collectionTracks(id),
}

/** Other services where a full version can be found by name. YouTube has its own lookup. */
export function fullVersions(track: Track) {
  const q = encodeURIComponent(`${track.artist} ${track.title}`)
  return [
    { name: 'Яндекс Музыка', url: `https://music.yandex.ru/search?text=${q}` },
    { name: 'Spotify', url: `https://open.spotify.com/search/${q}` },
  ]
}

export * from './types'
export * from './genres'
export { isDeezer } from './deezer'
export type { Period } from './audius'
