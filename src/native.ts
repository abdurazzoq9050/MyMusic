import { watch } from 'vue'
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { App } from '@capacitor/app'
import { usePlayer } from './stores/player'

interface NowPlaying {
  update(state: {
    title: string
    artist: string
    playing: boolean
    position: number
    duration: number
  }): Promise<void>
  addListener(
    event: 'action',
    fn: (a: { name: 'play' | 'pause' | 'next' | 'previous' | 'seek'; seconds: number }) => void,
  ): Promise<PluginListenerHandle>
}

/** Android only: background playback, lock screen controls, Back button. */
export function setupNative() {
  if (!Capacitor.isNativePlatform()) return
  const player = usePlayer()
  const nowPlaying = registerPlugin<NowPlaying>('NowPlaying')

  const report = () => {
    if (!player.current) return
    void nowPlaying.update({
      title: player.current.title,
      artist: player.current.artist,
      // Between tracks the audio is briefly silent, but the session goes on.
      playing: player.playing || player.buffering,
      position: player.time,
      duration: player.isLive ? 0 : player.duration,
    })
  }
  watch(() => [player.current, player.playing, player.buffering, player.duration, player.seeks], report)

  void nowPlaying.addListener('action', ({ name, seconds }) => {
    const active = player.playing || player.buffering
    if (name === 'next') player.next()
    else if (name === 'previous') player.previous()
    else if (name === 'seek') player.seek(seconds)
    else if ((name === 'play') !== active) player.toggle()
  })

  void App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) history.back()
    else void App.minimizeApp()
  })
}
