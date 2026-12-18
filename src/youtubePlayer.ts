/** YouTube's own embedded player, the only way its terms allow a video to play inside another app. */
export interface ClipPlayer {
  playVideo(): void
  pauseVideo(): void
  loadVideoById(video: { videoId: string; startSeconds: number }): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getDuration(): number
  destroy(): void
}
interface Options {
  host: string
  videoId: string
  playerVars: Record<string, string | number>
  events: {
    onReady(): void
    onStateChange(event: { data: number }): void
    onError(event: { data: number }): void
    onAutoplayBlocked(): void
  }
}
interface Api { Player: new (element: HTMLElement, options: Options) => ClipPlayer }
type Scope = { YT?: Partial<Api>; onYouTubeIframeAPIReady?: () => void }

/** States the player reports. */
export const ENDED = 0
export const PLAYING = 1
export const PAUSED = 2
export const BUFFERING = 3

let api: Promise<Api> | null = null
/** Loads YouTube's script on the first clip, and again after a failure. */
function loadApi(): Promise<Api> {
  return (api ??= new Promise<Api>((resolve, reject) => {
    const scope = window as unknown as Scope
    const script = document.createElement('script')
    const fail = () => {
      clearTimeout(timer)
      script.remove()
      api = null
      reject(new Error('YouTube не ответил. Проверьте интернет и попробуйте ещё раз.'))
    }
    const timer = setTimeout(fail, 15000)
    scope.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer)
      resolve(scope.YT as Api)
    }
    script.onerror = fail
    script.src = 'https://www.youtube.com/iframe_api'
    document.head.append(script)
  }))
}

export async function createPlayer(element: HTMLElement, videoId: string, events: Options['events'], cancelled: () => boolean, vars: Record<string, number> = {}) {
  const { Player } = await loadApi()
  if (cancelled()) return null
  return new Player(element, {
    // Sets no cookies until the clip plays.
    host: 'https://www.youtube-nocookie.com',
    videoId,
    // The WebView has no full-screen video; turning the phone enlarges the clip instead.
    playerVars: { autoplay: 1, playsinline: 1, fs: 0, rel: 0, hl: 'ru', origin: location.origin, ...vars },
    events,
  })
}

/** YouTube's error numbers in words. Labels often forbid playing a clip outside YouTube. */
export const clipError = (code: number) =>
  code === 101 || code === 150 ? 'Автор разрешил смотреть этот клип только в YouTube.'
    : code === 100 ? 'Этого клипа больше нет в YouTube.'
      : 'Клип не запустился здесь. Откройте его в YouTube.'
