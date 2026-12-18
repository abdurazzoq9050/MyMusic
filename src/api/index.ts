/**
 * The app's single music API. Only Epidemic Sound needs a key, which the user enters in the settings.
 *   Deezer         nearly all released music, as 30-second previews
 *   YouTube        whole songs, artists and albums once the user has signed in with Google; then it leads the search and charts
 *   Audius         full-length tracks by independent artists
 *   Radio Browser  live stations worldwide (music.radio)
 *   Epidemic Sound full-length tracks and collections (music.epidemic)
 * Artist and album calls go to the source that issued the ID.
 * To add a source, map its data to the types in ./types.
 */
import { audius } from './audius'
import { deezer, isDeezer } from './deezer'
import { epidemic, isEpidemic } from './epidemic'
import { google } from './google'
import { radio } from './radio'
import { clips, youtubeUrl } from './youtube'
import { isYouTube, youtubeMusic, type Hits } from './youtubeMusic'

const from = (id: string) => (isYouTube(id) ? youtubeMusic : isDeezer(id) ? deezer : audius)

/** YouTube's answer when the user is signed in. Deezer stands in when there is none, for example once the daily quota is spent. */
const lead = async <T>(youtube: () => Promise<T>, other: () => Promise<T>) => {
  if (!clips.available.value) return other()
  return youtube().catch((e) => other().catch(() => { throw e }))
}

export const music = {
  ...audius,
  radio,
  epidemic,
  /** A sign-in that only helps to find a track's page and clip on YouTube. */
  google,
  searchAll: (q: string): Promise<Hits> => lead(() => youtubeMusic.search(q), async () => {
    const [tracks, artists, albums] = await Promise.all([deezer.searchHits(q), deezer.searchHitArtists(q), deezer.searchHitAlbums(q)])
    return { tracks, artists, albums }
  }),
  /** The chart of a genre, or of all music. Deezer lacks some of the genres. */
  hits: (genre: { label: string; deezer?: number } | undefined, limit: number) =>
    lead(
      () => (genre ? youtubeMusic.genre(genre.label) : youtubeMusic.chart(limit)),
      async () => (genre && genre.deezer === undefined ? [] : deezer.hits(genre?.deezer ?? 0, limit)),
    ),
  hitAlbums: deezer.hitAlbums,
  previewUrl: deezer.previewUrl,
  youtubeUrl,
  clips,
  song: deezer.song,

  artist: (id: string) => from(id).artist(id),
  artistTracks: (id: string, limit = 50) => from(id).artistTracks(id, limit),
  artistAlbums: (id: string) => from(id).artistAlbums(id),
  artistPlaylists: async (id: string) => (isDeezer(id) || isYouTube(id) ? [] : audius.artistPlaylists(id)),
  relatedArtists: (id: string) => from(id).relatedArtists(id),
  collection: (id: string) => (isEpidemic(id) ? epidemic : from(id)).collection(id),
  collectionTracks: (id: string) => (isEpidemic(id) ? epidemic : from(id)).collectionTracks(id),
}

export * from './types'
export * from './genres'
export { isDeezer } from './deezer'
export { isYouTube } from './youtubeMusic'
export { isEpidemic } from './epidemic'
export { ApiError } from './http'
export type { Period } from './audius'
