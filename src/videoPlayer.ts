import { BUFFERING, createPlayer, ENDED, PAUSED, PLAYING, type ClipPlayer } from './youtubePlayer'

/**
 * YouTube's embedded player, shaped like the part of an audio element the player store uses.
 * YouTube's terms want the video in sight, so it plays only while the player screen lends it a place (`attach`),
 * and pauses when that goes. Without a place, play() emits 'screen' to ask for one. Never hide or cover it.
 */
export class VideoPlayer extends EventTarget {
  duration = NaN
  error = null
  private id = ''
  /** The video that is in the YouTube player. */
  private shown = ''
  private position = 0
  private wanted = false
  private host: HTMLElement | null = null
  private player: ClipPlayer | null = null
  private creating = false
  /** Changes when the YouTube player is thrown away, so its late events are dropped. */
  private turn = 0
  private ticker: ReturnType<typeof setInterval> | undefined

  constructor() {
    super()
    globalThis.document?.addEventListener('visibilitychange', () => document.hidden && this.pause())
  }

  attach(host: HTMLElement) {
    this.host = host
    if (this.wanted) void this.play()
  }
  detach() {
    this.position = this.currentTime
    this.wanted = false
    this.discard()
    this.host = null
    this.emit('pause')
    this.emit('blocked')
  }

  load(id: string) {
    this.id = id
    // The same video again starts over too.
    this.shown = ''
    this.position = 0
    this.duration = NaN
    this.wanted = false
  }
  async play() {
    this.wanted = true
    if (!this.host) return this.emit('screen')
    if (this.creating) return
    if (!this.player) return this.create(this.host)
    if (this.shown === this.id) return this.player.playVideo()
    this.shown = this.id
    this.player.loadVideoById({ videoId: this.id, startSeconds: this.position })
  }
  pause() {
    this.wanted = false
    this.player?.pauseVideo()
  }
  release() {
    this.id = ''
    this.wanted = false
    this.discard()
  }

  get currentTime() {
    return this.player && this.shown === this.id ? this.player.getCurrentTime() || this.position : this.position
  }
  set currentTime(seconds: number) {
    this.position = seconds
    if (this.shown === this.id) this.player?.seekTo(seconds, true)
  }

  private async create(host: HTMLElement) {
    this.creating = true
    const turn = ++this.turn
    const current = () => turn === this.turn
    this.shown = this.id
    // YouTube replaces this element, so Vue must not own it.
    const slot = document.createElement('div')
    host.replaceChildren(slot)
    try {
      const made = await createPlayer(slot, this.id, {
        onReady: () => {
          if (!current()) return made?.destroy()
          this.player = made
          this.creating = false
          if (!this.wanted) made!.pauseVideo()
          else if (this.shown !== this.id) void this.play()
        },
        onStateChange: ({ data }) => current() && this.change(data),
        onError: () => current() && this.emit('error'),
        onAutoplayBlocked: () => current() && this.emit('blocked'),
      }, () => !current(), { controls: 0, start: Math.floor(this.position) })
    } catch {
      if (!current()) return
      this.creating = false
      this.emit('error')
    }
  }
  private change(state: number) {
    // A state of the video before this one.
    if (this.shown !== this.id) return
    clearInterval(this.ticker)
    if (state === PLAYING) {
      this.position = 0
      this.duration = this.player?.getDuration() || NaN
      this.emit('durationchange')
      this.emit('playing')
      this.ticker = setInterval(() => this.emit('timeupdate'), 500)
    } else if (state === BUFFERING) this.emit('waiting')
    else if (state === PAUSED) {
      this.emit('pause')
      // A late answer to pause() must not stop the track that is being started meanwhile.
      if (this.wanted) this.emit('blocked')
      this.wanted = false
    } else if (state === ENDED) {
      this.emit('pause')
      this.emit('ended')
    }
  }
  private discard() {
    this.turn++
    this.creating = false
    clearInterval(this.ticker)
    this.player?.destroy()
    this.player = null
    this.shown = ''
    this.host?.replaceChildren()
  }
  private emit(name: string) {
    this.dispatchEvent(new Event(name))
  }
}
