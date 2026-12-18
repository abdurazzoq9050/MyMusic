import { beforeEach, expect, it, vi } from 'vitest'

const native = { authorize: vi.fn(), clearToken: vi.fn(async () => {}) }
vi.mock('@capacitor/core', () => ({ registerPlugin: () => native, Capacitor: { isNativePlatform: () => true } }))
const signal = new AbortController().signal

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} })
})

it('replaces a token Google refuses, once', async () => {
  native.authorize.mockResolvedValueOnce({ token: 'old' }).mockResolvedValueOnce({ token: 'new' })
  vi.stubGlobal('fetch', async (_: string, o: { headers: { Authorization: string } }) =>
    new Response('', { status: o.headers.Authorization === 'Bearer new' ? 200 : 401 }))
  const { google } = await import('./google')
  expect((await google.fetch('https://x', signal)).status).toBe(200)
  expect(native.clearToken).toHaveBeenCalledWith({ token: 'old' })
})
it('asks to sign in again when the permission is gone, but not when offline', async () => {
  native.authorize.mockResolvedValueOnce({ token: 't' })
  const { google } = await import('./google')
  await google.signIn()
  native.authorize.mockRejectedValueOnce({ code: 'FAILED' })
  await expect(google.fetch('https://x', signal)).rejects.toBeTruthy()
  expect([google.connected.value, google.expired.value]).toEqual([true, false])
  native.authorize.mockRejectedValueOnce({ code: 'SIGN_IN_REQUIRED' })
  await expect(google.fetch('https://x', signal)).rejects.toBeTruthy()
  expect([google.connected.value, google.expired.value]).toEqual([false, true])
})
