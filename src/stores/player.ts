import { Capacitor } from '@capacitor/core'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { ApiError, isDeezer, isEpidemic, isYouTube, music, type Track } from '@/api'
import { cancelResolution, giveUp, refreshStream, resolveStream, type AudioStream } from '@/audioSource'
import { StreamPlayer } from '@/streamPlayer'
import { VideoPlayer } from '@/videoPlayer'
import { useFiles } from './files'
import { useLibrary } from './library'
import { nextIndex, removeAt, shuffleAround, type Repeat } from './queue'
import { load, save } from './storage'
import { useToast } from './toast'
import { loadWave, MOODS, type Mood } from './wave'

/** How long a preview waits for a full version to be found. A later find is used next time. */
const PATIENCE = 2500

export const usePlayer = defineStore('player', () => {
  const library = useLibrary()
  const files = useFiles()
  const toast = useToast()
  const element = new Audio()
  element.preload = 'auto'
  /** Plays the streams found by audioSource on the phone; a browser plays them in the element. */
  const exo = Capacitor.isNativePlatform() ? new StreamPlayer() : null
  /** Plays whole songs from YouTube, in sight on the player screen. */
  const tube = new VideoPlayer()
  let audio: HTMLAudioElement | StreamPlayer | VideoPlayer = element

  const saved = load<{ queue: Track[]; index: number }>('queue', { queue: [], index: -1 })
  const queue = shallowRef<Track[]>(saved.queue)
  const index = ref(saved.index)
  /** Queue order from before shuffle was turned on. */
  let unshuffled: Track[] = [...saved.queue]

  const playing = ref(false)
  const buffering = ref(false)
  const time = ref(0)
  /** Counts seeks, so the lock screen can update its position. */
  const seeks = ref(0)
  const duration = ref(saved.queue[saved.index]?.duration ?? 0)
  const shuffle = ref(false)
  const repeat = ref<Repeat>('off')
  const wave = shallowRef<Mood | null>(null)
  const waveLoading = ref(false)

  const current = computed<Track | null>(() => queue.value[index.value] ?? null)
  /** The full-length stream being played in place of a preview or for a link. */
  const stream = shallowRef<AudioStream | null>(null)
  /** The YouTube video that plays in place of a preview, if any. */
  const video = ref('')
  /** The user wants whole songs from YouTube rather than previews. */
  const whole = ref(load('whole', true))
  /** The user prefers music videos to plain recordings. Tracks without one play the recording. */
  const preferClip = ref(load('clips', false))
  /** What plays from YouTube is the music video. */
  const isClip = ref(false)
  /** The video waits for the player screen to be opened. */
  const wantsScreen = ref(false)
  /** The track from YouTube whose other version, song or clip, the user asked for. */
  let switched = ''
  /** Videos YouTube would not play here. */
  const unplayable = new Set<string>()
  const isLive = computed(() => current.value?.kind === 'station')

  let failures = 0
  /** The track whose audio is in the player, if any. */
  let loaded: Track | null = null
  /** The track whose stream is being looked up. */
  let resolving: Track | null = null
  /** Where the stream's address last had to be renewed, or -1. */
  let renewedAt = -1
  /** Why the source refused the track, when the next one would fare no better. */
  let refusal = ''
  /** Object URL of the user's file in the player. */
  let fileUrl = ''
  /** Changes whenever the user starts something new, so late wave results are dropped. */
  let session = 0

  watch([queue, index], () => save('queue', { queue: queue.value, index: index.value }))

  async function start() {
    const track = current.value
    if (!track) return
    time.value = 0
    duration.value = track.duration
    buffering.value = true
    library.remember(track)
    stream.value = null
    renewedAt = -1
    if (resolving && resolving.id !== track.id) cancelResolution()
    resolving = null
    refusal = ''
    if (track.kind === 'preview' || track.kind === 'file' || track.kind === 'external' || track.kind === 'video' || isEpidemic(track.id)) {
      audio.pause()
      await files.ready
      // The user's own copy comes first, then an authorized stream, then the preview.
      const own = track.kind === 'file' ? track : files.match(track)
      const blob = own && (await files.audio(own.id).catch(() => undefined))
      const preview = !blob && track.kind === 'preview' ? music.previewUrl(track.id).catch(() => '') : ''
      const found = blob || track.kind === 'file' || track.kind === 'video' ? null : await lookUp(track)
      const clip = !blob && !found && (track.kind === 'preview' || track.kind === 'video') ? await findVideo(track) : ''
      const url = found || clip ? '' : await preview
      // The user moved on, or pressed pause, while the link was loading.
      if (current.value !== track || !buffering.value) return
      if (!blob && !found && !clip && !url) return fail()
      video.value = clip
      const old = fileUrl
      fileUrl = blob ? URL.createObjectURL(blob) : ''
      if (own && blob) duration.value = own.duration
      if (clip) use(tube).load(clip)
      else if (found) loadStream(found)
      else use(element).src = fileUrl || url
      if (old) URL.revokeObjectURL(old)
    } else {
      video.value = ''
      use(element).src = track.streamUrl
    }
    if (track.kind === 'station') music.radio.reportPlay(track.id)
    loaded = track
    setMediaSession(track)
    if (wave.value && queue.value.length - index.value < 5) void extendWave()
    await resume()
  }

  async function findVideo(track: Track): Promise<string> {
    if (current.value !== track || (track.kind === 'preview' && !(whole.value && music.clips.available.value))) return ''
    const order: ('clip' | 'id')[] = preferClip.value ? ['clip', 'id'] : ['id', 'clip']
    // A track from YouTube is a video already. Its other version takes a search, so it is found only on request.
    if (track.kind === 'video') {
      if (!!track.clip !== (order[0] === 'clip')) order.reverse()
      if (switched === track.id) order.reverse()
      else order.length = 1
    }
    try {
      // One search finds both. Either is the whole song, so each stands in for the other.
      for (const what of order) {
        const id = await music.clips.find(track, what)
        if (!id || unplayable.has(id)) continue
        if (current.value === track) isClip.value = what === 'clip'
        return id
      }
    } catch (e) {
      toast.show((e as Error).message)
    }
    return ''
  }
  /** Turns whole songs from YouTube on or off, for this track and the ones after it. */
  function setWhole(on: boolean) {
    whole.value = on
    save('whole', on)
    if (current.value?.kind === 'preview') void start()
  }
  /** Switches between the song and its music video, for this track and the ones after it. */
  async function setClip(on: boolean) {
    const track = current.value
    if (!track || !video.value || on === isClip.value) return
    const id = await music.clips.find(track, on ? 'clip' : 'id').catch(() => '')
    if (current.value !== track || !video.value) return
    if (!id || unplayable.has(id)) return toast.show(on ? 'Клип для этого трека не нашёлся' : 'На YouTube есть только клип этого трека')
    if (track.kind === 'video') switched = on === !!track.clip ? '' : track.id
    else {
      preferClip.value = on
      save('clips', on)
    }
    // Sometimes the music video is the only recording.
    if (id === video.value) isClip.value = on
    else void start()
  }
  function playWhole(track: Track) {
    whole.value = true
    save('whole', true)
    const at = queue.value.findIndex((t) => t.id === track.id)
    if (at >= 0) jump(at)
    else play([track])
  }
  /** The player screen lends the video its place, and takes it back with null. */
  function setScreen(place: HTMLElement | null) {
    wantsScreen.value = false
    if (place) tube.attach(place)
    else tube.detach()
  }

  function use<T extends HTMLAudioElement | StreamPlayer | VideoPlayer>(next: T): T {
    if (audio !== next) {
      audio.pause()
      if (audio === exo) exo.release()
      if (audio === tube) tube.release()
      audio = next
    }
    return next
  }

  async function lookUp(track: Track) {
    resolving = track
    const lookup = resolveStream(track).catch((e) => {
      if (isEpidemic(track.id) && e instanceof ApiError && current.value === track) refusal = e.message
      return null
    })
    // These have no preview to fall back to.
    if (track.kind === 'external' || isEpidemic(track.id)) return lookup
    return Promise.race([lookup, new Promise<null>((done) => setTimeout(done, PATIENCE, null))])
  }

  function loadStream(found: AudioStream, position = 0) {
    stream.value = found
    duration.value = found.duration || duration.value
    if (exo) return use(exo).load(found.url, found.headers, position)
    use(element).src = found.url
    if (position) element.currentTime = position
  }

  /** A stream broke off: its address may have expired, so get a new one and go on from the same place. */
  async function renew() {
    const track = current.value!
    const position = time.value
    renewedAt = position
    playing.value = false
    buffering.value = true
    const fresh = await refreshStream(track).catch(() => null)
    if (current.value !== track || !buffering.value) return
    if (fresh) {
      loadStream(fresh, position)
      return resume()
    }
    if (track.kind !== 'preview') return fail()
    giveUp(track)
    void start()
  }

  async function resume() {
    try {
      await audio.play()
    } catch (e) {
      // AbortError: another track replaced this one. Load errors go to the error event.
      if ((e as Error).name === 'NotAllowedError') {
        buffering.value = false
        toast.show('Нажмите «Играть», чтобы начать')
      }
    }
  }

  function stop() {
    audio.pause()
    buffering.value = false
  }

  function play(tracks: Track[], at = 0) {
    if (!tracks.length) return
    session++
    wave.value = null
    waveLoading.value = false
    failures = 0
    unshuffled = [...tracks]
    queue.value = shuffle.value ? shuffleAround(tracks, at) : [...tracks]
    index.value = shuffle.value ? 0 : at
    void start()
  }

  const waveTracks = (mood: Mood) =>
    loadWave(
      mood,
      {
        liked: library.liked,
        history: library.history,
        artistIds: library.artists.map((a) => a.id).filter((id) => !isDeezer(id) && !isYouTube(id)),
      },
      new Set([...queue.value, ...library.history.slice(0, 100)].map((t) => t.id)),
    )

  async function playWave(mood: Mood = MOODS[0]!) {
    const mine = ++session
    waveLoading.value = true
    try {
      const tracks = await waveTracks(mood)
      if (mine !== session) return
      failures = 0
      shuffle.value = false
      repeat.value = 'off'
      unshuffled = [...tracks]
      queue.value = tracks
      index.value = 0
      wave.value = mood
      void start()
    } catch (e) {
      if (mine === session) toast.show((e as Error).message)
    } finally {
      if (mine === session) waveLoading.value = false
    }
  }

  let extending = false
  async function extendWave() {
    if (!wave.value || extending) return
    extending = true
    const mine = session
    try {
      const more = await waveTracks(wave.value)
      if (mine === session) append(more)
    } catch {
      // The next track change tries again.
    } finally {
      extending = false
    }
  }

  function append(tracks: Track[]) {
    queue.value = [...queue.value, ...tracks]
    unshuffled = [...unshuffled, ...tracks]
  }

  function addToQueue(track: Track) {
    if (!current.value) return play([track])
    append([track])
    toast.show('Добавлено в очередь')
  }

  function playNext(track: Track) {
    if (!current.value) return play([track])
    const original = unshuffled.indexOf(current.value)
    queue.value = queue.value.toSpliced(index.value + 1, 0, track)
    unshuffled = unshuffled.toSpliced(original + 1, 0, track)
    toast.show('Сыграет следующим')
  }

  function removeFromQueue(at: number) {
    if (at === index.value) return
    const original = unshuffled.indexOf(queue.value[at]!)
    if (original >= 0) unshuffled = unshuffled.toSpliced(original, 1)
    const result = removeAt(queue.value, index.value, at)
    queue.value = result.list
    index.value = result.index
  }

  function jump(at: number) {
    failures = 0
    index.value = at
    void start()
  }

  function toggle() {
    if (!current.value) return void playWave()
    if (playing.value || buffering.value) return stop()
    // Nothing is loaded after a page reload, and a live stream must rejoin the broadcast.
    if (loaded !== current.value || audio.error || isLive.value) return void start()
    void resume()
  }

  function next(ended = false) {
    const to = nextIndex(queue.value.length, index.value, repeat.value, ended)
    if (to < 0) return stop()
    index.value = to
    void start()
  }

  function previous() {
    if (time.value > 3 || index.value <= 0) return seek(0)
    index.value--
    void start()
  }

  function seek(seconds: number) {
    if (isLive.value || loaded !== current.value) return
    time.value = seconds
    audio.currentTime = seconds
    seeks.value++
  }

  function toggleShuffle() {
    shuffle.value = !shuffle.value
    const track = current.value
    if (!track) return
    if (shuffle.value) {
      queue.value = shuffleAround(queue.value, index.value)
      index.value = 0
    } else {
      queue.value = [...unshuffled]
      index.value = Math.max(0, unshuffled.indexOf(track))
    }
  }

  function cycleRepeat() {
    repeat.value = repeat.value === 'off' ? 'all' : repeat.value === 'all' ? 'one' : 'off'
  }

  tube.addEventListener('screen', () => (wantsScreen.value = true))

  for (const player of [element, exo, tube]) {
    // Only the player in use is heard.
    const on = (event: string, fn: () => void) => player?.addEventListener(event, () => player === audio && fn())
    on('playing', () => {
      playing.value = true
      buffering.value = false
      failures = 0
    })
    on('pause', () => (playing.value = false))
    on('waiting', () => (buffering.value = true))
    // Only the video: stopped by YouTube, or the browser wants a press first.
    on('blocked', () => (buffering.value = false))
    on('timeupdate', () => (time.value = audio.currentTime))
    on('durationchange', () => {
      if (Number.isFinite(audio.duration)) duration.value = audio.duration
    })
    on('ended', () => next(true))
    // Breaking off again at the same place means a new address does not help.
    on('error', () => (audio === tube ? skipVideo() : stream.value && (renewedAt < 0 || time.value > renewedAt + 5) ? void renew() : fail()))
  }
  /** Many labels let their videos play only on YouTube itself. Tries the other video, then the preview. */
  function skipVideo() {
    unplayable.add(video.value)
    toast.show('YouTube не даёт играть это видео здесь. Включаем другую версию.')
    void start()
  }
  function fail() {
    playing.value = false
    buffering.value = false
    if (refusal) return toast.show(refusal)
    const title = current.value?.title ?? 'Трек'
    const canSkip = !isLive.value && index.value + 1 < queue.value.length && ++failures < 4
    toast.show(canSkip ? `«${title}» недоступен, включаем следующий` : `Не удалось включить «${title}»`)
    if (canSkip) next()
  }

  function setMediaSession(track: Track) {
    if (!('mediaSession' in navigator)) return
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      artwork: track.art.slice(0, 1).map((src) => ({ src })),
    })
  }
  if ('mediaSession' in navigator) {
    const on = navigator.mediaSession.setActionHandler.bind(navigator.mediaSession)
    on('play', toggle)
    on('pause', stop)
    on('nexttrack', () => next())
    on('previoustrack', previous)
    on('seekto', (d) => d.seekTime !== undefined && seek(d.seekTime))
  }

  return {
    queue, index, current, stream, video, isClip, whole, wantsScreen, isLive, playing, buffering, time, duration, seeks,
    shuffle, repeat, wave, waveLoading,
    play, playWave, addToQueue, playNext, removeFromQueue, jump, toggle, next, previous,
    setWhole, setClip, playWhole, setScreen, seek, toggleShuffle, cycleRepeat,
  }
})
