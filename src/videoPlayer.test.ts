import { beforeEach, expect, it, vi } from 'vitest'

let events: { onReady(): void; onStateChange(e: { data: number }): void }
const tube = {
  playVideo: vi.fn(), pauseVideo: vi.fn(), loadVideoById: vi.fn(), destroy: vi.fn(), seekTo: vi.fn(),
  getCurrentTime: () => 42, getDuration: () => 200,
}
const create = vi.fn(async (_el: unknown, _id: string, e: typeof events, _cancelled: unknown, _vars: object) => {
  events = e
  setTimeout(() => events.onReady())
  return tube
})
vi.mock('./youtubePlayer', () => ({ createPlayer: create, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 }))
vi.stubGlobal('document', { createElement: () => ({}), addEventListener() {} })
const host = { replaceChildren() {} } as unknown as HTMLElement
const settle = () => new Promise((done) => setTimeout(done, 5))

async function player() {
  const { VideoPlayer } = await import('./videoPlayer')
  const p = new VideoPlayer()
  const heard: string[] = []
  for (const name of ['playing', 'pause', 'blocked', 'ended', 'screen']) p.addEventListener(name, () => heard.push(name))
  return { p, heard }
}
beforeEach(() => vi.clearAllMocks())

it('asks for a place in sight, and goes on from the same moment when it gets it back', async () => {
  const { p, heard } = await player()
  p.load('a')
  await p.play()
  expect([heard, create.mock.calls.length]).toEqual([['screen'], 0])
  p.attach(host)
  await settle()
  events.onStateChange({ data: 1 })
  expect(heard).toEqual(['screen', 'playing'])
  p.detach()
  expect([tube.destroy.mock.calls.length, heard.slice(-2)]).toEqual([1, ['pause', 'blocked']])
  void p.play()
  p.attach(host)
  expect(create.mock.calls.at(-1)!.slice(-1)).toEqual([{ controls: 0, start: 42 }])
  p.release()
})
it('is not stopped by a late pause of the video before, and repeats the same video from the start', async () => {
  const { p, heard } = await player()
  p.attach(host)
  p.load('a')
  await p.play()
  await settle()
  events.onStateChange({ data: 1 })
  p.pause()
  events.onStateChange({ data: 2 })
  expect(heard).toEqual(['playing', 'pause'])
  p.load('a')
  await p.play()
  expect(tube.loadVideoById).toHaveBeenCalledWith({ videoId: 'a', startSeconds: 0 })
  p.release()
})
