/** Anything the player can play: a full track, a 30-second preview, a live station, the user's own file, a YouTube video or a page with free music. */
export interface Track {
  kind: 'track' | 'preview' | 'station' | 'file' | 'external' | 'video'
  id: string
  title: string
  artist: string
  artistId: string | null
  /** Image URLs to try in order. */
  art: string[]
  /** Seconds. 0 for live stations. */
  duration: number
  genre: string
  mood: string
  plays: number
  streamUrl: string
  /** The YouTube video is a music video rather than a plain recording. */
  clip?: boolean
}

export interface Artist {
  id: string
  name: string
  handle: string
  bio: string
  art: string[]
  cover: string[]
  followers: number
  trackCount: number
}

export interface Collection {
  id: string
  title: string
  description: string
  isAlbum: boolean
  art: string[]
  ownerId: string
  ownerName: string
  trackCount: number
}

export interface Country {
  code: string
  name: string
  stations: number
}
