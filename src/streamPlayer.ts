import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

interface About { id: number }
export interface StreamState extends About { playing: boolean; buffering: boolean; position: number; duration: number }

const native = registerPlugin<{
  load(options: { id: number; url: string; headers: Record<string, string>; position: number }): Promise<void>
  play(): Promise<void>
  pause(): Promise<void>
  seek(options: { position: number }): Promise<void>
  release(): Promise<void>
  addListener(event: 'state', fn: (state: StreamState) => void): Promise<PluginListenerHandle>
  addListener(event: 'ended' | 'error', fn: (event: About & { code?: string; status?: number }) => void): Promise<PluginListenerHandle>
}>('StreamPlayer')

/**
 * ExoPlayer on the phone, shaped like the part of an audio element the player store uses.
 * See StreamPlayer.kt.
 */
export class StreamPlayer extends EventTarget {
  duration = NaN
  error: { code: string; status: number } | null = null
  private id = 0
  private position = 0
  private state = { playing: false, buffering: false }

  constructor() {
    super()
    // Events of a stream that has been replaced are dropped by their ID.
    void native.addListener('state', (s) => s.id === this.id && this.update(s))
    void native.addListener('ended', ({ id }) => id === this.id && this.emit('ended'))
    void native.addListener('error', ({ id, code = '', status = 0 }) => {
      if (id !== this.id) return
      this.error = { code, status }
      this.emit('error')
    })
  }

  load(url: string, headers: Record<string, string>, position = 0) {
    this.id++
    this.error = null
    this.duration = NaN
    this.position = position
    this.state = { playing: false, buffering: false }
    void native.load({ id: this.id, url, headers, position })
  }
  async play() {
    this.error = null
    await native.play()
  }
  pause() {
    void native.pause()
  }
  release() {
    this.id++
    void native.release()
  }
  get currentTime() {
    return this.position
  }
  set currentTime(position: number) {
    this.position = position
    void native.seek({ position })
  }

  private update(next: StreamState) {
    const old = this.state
    this.state = { playing: next.playing, buffering: next.buffering }
    this.position = next.position
    if (next.duration && next.duration !== this.duration) {
      this.duration = next.duration
      this.emit('durationchange')
    }
    this.emit('timeupdate')
    if (next.playing && !old.playing) this.emit('playing')
    if (!next.playing && old.playing) this.emit('pause')
    if (next.buffering && !old.buffering) this.emit('waiting')
  }
  private emit(name: string) {
    this.dispatchEvent(new Event(name))
  }
}
