import { ref } from 'vue'
import { music, type Track } from '@/api'
import { usePlayer } from './stores/player'

/** Opens a preview's full version in another service (its app, on a phone) and pauses the preview. */
export function useFullVersion() {
  const player = usePlayer()
  const opening = ref(false)
  function leave(url: string) {
    if (player.playing || player.buffering) player.toggle()
    window.open(url, '_blank', 'noreferrer')
  }
  const openDeezer = (track: Track) => leave(music.deezerUrl(track.id))
  async function openYouTube(track: Track) {
    if (opening.value) return
    opening.value = true
    try {
      leave(await music.youtubeUrl(track))
    } finally {
      opening.value = false
    }
  }
  return { opening, openDeezer, openYouTube }
}
