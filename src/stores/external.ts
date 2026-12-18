import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import { Capacitor } from '@capacitor/core'
import type { Track } from '@/api'
import { cancelResolution, getStreamUrl, linkTrack, type Album, type ResolveError } from '@/audioSource'

const MESSAGES: Record<string, string> = {
  UNSUPPORTED_URL: 'Подходят ссылки на страницу записи на archive.org или файл на commons.wikimedia.org.',
  LICENSE_NOT_VERIFIED: 'Не удалось подтвердить свободную лицензию, поэтому запись не включена.',
  NOT_FOUND: 'По этой ссылке ничего нет. Проверьте адрес.',
  NO_AUDIO: 'На этой странице нет аудио, которое можно слушать онлайн.',
  NETWORK: 'Сайт не отвечает. Проверьте интернет и попробуйте ещё раз.',
}

/** Opens a link to freely licensed music. */
export const useExternal = defineStore('external', () => {
  const available = Capacitor.isNativePlatform()
  const busy = ref(false)
  const error = ref('')
  /** Filled in when the link leads to several recordings. */
  const album = shallowRef<Album | null>(null)

  async function open(page: string): Promise<Track | null> {
    busy.value = true
    error.value = ''
    album.value = null
    try {
      const stream = await getStreamUrl(page)
      return linkTrack(stream.page, stream)
    } catch (e) {
      const { code = '', data } = e as ResolveError
      if (code === 'CHOOSE_TRACK' && data?.album) album.value = data.album
      else if (code !== 'CANCELLED') error.value = MESSAGES[code] ?? 'Не удалось открыть запись. Попробуйте ещё раз.'
      return null
    } finally {
      busy.value = false
    }
  }
  const albumTracks = () =>
    (album.value?.tracks ?? []).map((t) => linkTrack(t.url, { ...t, artist: album.value!.artist }))

  return { available, busy, error, album, open, albumTracks, cancel: cancelResolution }
})
