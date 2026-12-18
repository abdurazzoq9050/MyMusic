import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef } from 'vue'
import type { Track } from '@/api'
import { plainTitle, sameArtist } from '@/match'
import { idb } from './idb'

interface Meta { track: Track; cover: Blob | null }
const COVER = 480

async function shrink(data: BlobPart): Promise<Blob | null> {
  try {
    const image = await createImageBitmap(new Blob([data]))
    const scale = Math.min(1, COVER / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    image.close()
    return await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.85))
  } catch {
    return null
  }
}

async function read(file: File): Promise<Meta> {
  // Loaded on first use: most visits never add a file.
  const { parseBlob } = await import('music-metadata')
  const { common, format } = await parseBlob(file, { duration: true })
  // Without tags, "Artist - Title.mp3" is the usual naming.
  const name = file.name.replace(/\.[^.]+$/, '')
  const dash = name.indexOf(' - ')
  const id = `file-${crypto.randomUUID()}`
  const picture = common.picture?.[0]
  const cover = picture ? await shrink(picture.data as BlobPart) : null
  return {
    cover,
    track: {
      kind: 'file',
      id,
      title: common.title?.trim() || (dash > 0 ? name.slice(dash + 3).trim() : name),
      artist: common.artist?.trim() || (dash > 0 ? name.slice(0, dash).trim() : 'Неизвестный артист'),
      artistId: null,
      art: cover ? [`cover:${id}`] : [],
      duration: Math.round(format.duration ?? 0),
      genre: common.genres?.[0] ?? '',
      mood: '',
      plays: 0,
      streamUrl: '',
    },
  }
}

/** The user's own audio files, copied into the app so they play in full, offline and in the background. */
export const useFiles = defineStore('files', () => {
  const tracks = shallowRef<Track[]>([])
  /** "cover:<id>" to an object URL. */
  const covers = reactive(new Map<string, string>())
  const progress = ref<{ done: number; total: number } | null>(null)

  function put({ track, cover }: Meta) {
    if (cover) covers.set(`cover:${track.id}`, URL.createObjectURL(cover))
    tracks.value = [track, ...tracks.value]
  }
  const ready = idb<Meta[]>('readonly', (s) => s.getAll(IDBKeyRange.bound('meta:', 'meta;')))
    .then((all) => all.sort((a, b) => a.track.title.localeCompare(b.track.title, 'ru')).reverse().forEach(put))
    .catch(() => {})

  const byTitle = computed(() => {
    const map = new Map<string, Track[]>()
    for (const t of tracks.value) {
      const key = plainTitle(t.title)
      map.set(key, [...(map.get(key) ?? []), t])
    }
    return map
  })
  /** The user's own copy of a catalogue track, if there is one. */
  const match = (track: Track) =>
    byTitle.value.get(plainTitle(track.title))?.find((t) => sameArtist(t.artist, track.artist))

  const audio = (id: string) => idb<Blob | undefined>('readonly', (s) => s.get(`audio:${id}`))

  async function add(files: File[]) {
    await ready
    const result = { added: 0, repeated: 0, failed: 0, full: false }
    progress.value = { done: 0, total: files.length }
    // Asks the system not to clear the files when the phone runs low on space.
    void navigator.storage?.persist?.().catch(() => {})
    for (const file of files) {
      try {
        const meta = await read(file)
        const twin = match(meta.track)
        if (twin && Math.abs(twin.duration - meta.track.duration) < 3) {
          result.repeated++
        } else {
          await idb('readwrite', (s) => {
            s.put(file, `audio:${meta.track.id}`)
            return s.put(meta, `meta:${meta.track.id}`)
          })
          put(meta)
          result.added++
        }
      } catch (e) {
        if ((e as Error | null)?.name === 'QuotaExceededError') {
          result.full = true
          break
        }
        result.failed++
      }
      progress.value = { done: progress.value.done + 1, total: files.length }
    }
    progress.value = null
    return result
  }

  async function remove(id: string) {
    await idb('readwrite', (s) => {
      s.delete(`audio:${id}`)
      return s.delete(`meta:${id}`)
    })
    tracks.value = tracks.value.filter((t) => t.id !== id)
    const url = covers.get(`cover:${id}`)
    if (url) URL.revokeObjectURL(url)
    covers.delete(`cover:${id}`)
  }

  return { tracks, covers, progress, ready, match, audio, add, remove }
})
