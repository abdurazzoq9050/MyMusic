import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { music, type Track } from '@/api'
import { usePlayer } from './stores/player'
import { useToast } from './stores/toast'
import { useUi } from './stores/ui'

/** Opens a track's video in YouTube (its app, on a phone), or its clip in the app's own screen. */
export function useFullVersion() {
  const player = usePlayer()
  const toast = useToast()
  const ui = useUi()
  const router = useRouter()
  /** The service whose link is being looked up. */
  const opening = ref<'' | 'youtube' | 'clip'>('')
  function leave(url: string) {
    if (player.playing || player.buffering) player.toggle()
    window.open(url, '_blank', 'noreferrer')
  }
  async function openYouTube(track: Track) {
    if (opening.value) return
    opening.value = 'youtube'
    try {
      leave(await music.youtubeUrl(track))
    } finally {
      opening.value = ''
    }
  }
  /** Plays the music video in the app's own clip screen. */
  async function openClip(track: Track) {
    if (opening.value) return
    opening.value = 'clip'
    try {
      const id = await music.clips.find(track)
      // An open sheet would make the router stay on this page.
      ui.menu = null
      if (id) void router.push({ path: `/clip/${id}`, query: { title: track.title, artist: track.artist } })
      else toast.show('Клип для этого трека не нашёлся')
    } catch (e) {
      toast.show((e as Error).message)
    } finally {
      opening.value = ''
    }
  }
  return { opening, openYouTube, openClip }
}
