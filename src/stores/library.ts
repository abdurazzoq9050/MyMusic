import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Artist, Collection, Track } from '@/api'
import { load, save } from './storage'

export interface MyPlaylist {
  id: string
  title: string
  tracks: Track[]
}

export const useLibrary = defineStore('library', () => {
  const liked = ref<Track[]>(load('liked', []))
  const stations = ref<Track[]>(load('stations', []))
  const history = ref<Track[]>(load('history', []))
  const artists = ref<Artist[]>(load('artists', []))
  const collections = ref<Collection[]>(load('collections', []))
  const playlists = ref<MyPlaylist[]>(load('playlists', []))

  for (const [key, source] of Object.entries({
    liked, stations, history, artists, collections, playlists,
  })) {
    watch(source, (value) => save(key, value), { deep: true })
  }

  const likedIds = computed(() => new Set([...liked.value, ...stations.value].map((t) => t.id)))
  const isLiked = (id: string) => likedIds.value.has(id)

  /** Adds the item to the front, or removes it if it is already there. */
  function toggle<T extends { id: string }>(list: T[], item: T) {
    const at = list.findIndex((x) => x.id === item.id)
    if (at >= 0) list.splice(at, 1)
    else list.unshift(item)
  }
  const toggleLike = (t: Track) =>
    toggle(t.kind === 'station' ? stations.value : liked.value, t)
  const toggleArtist = (a: Artist) => toggle(artists.value, a)
  const toggleCollection = (c: Collection) => toggle(collections.value, c)

  function remember(track: Track) {
    history.value = [track, ...history.value.filter((t) => t.id !== track.id)].slice(0, 200)
  }

  function createPlaylist(title: string, tracks: Track[] = []): MyPlaylist {
    const playlist = { id: crypto.randomUUID(), title: title.trim() || 'Новый плейлист', tracks }
    playlists.value.unshift(playlist)
    return playlist
  }
  function addToPlaylist(id: string, track: Track): boolean {
    const playlist = playlists.value.find((p) => p.id === id)
    if (!playlist || playlist.tracks.some((t) => t.id === track.id)) return false
    playlist.tracks.push(track)
    return true
  }
  function deletePlaylist(id: string) {
    playlists.value = playlists.value.filter((p) => p.id !== id)
  }

  /** Drops a deleted file from every list. */
  function forget(id: string) {
    liked.value = liked.value.filter((t) => t.id !== id)
    history.value = history.value.filter((t) => t.id !== id)
    for (const p of playlists.value) p.tracks = p.tracks.filter((t) => t.id !== id)
  }

  return {
    liked, stations, history, artists, collections, playlists,
    isLiked, toggleLike, toggleArtist, toggleCollection, remember,
    createPlaylist, addToPlaylist, deletePlaylist, forget,
  }
})
