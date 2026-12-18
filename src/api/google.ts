import { Capacitor, registerPlugin } from '@capacitor/core'
import { computed, ref } from 'vue'
import { load, save } from '@/stores/storage'
import { ApiError } from './http'

/**
 * Google sign-in, which lets the YouTube lookup work without an API key. Android only. See GoogleAuthPlugin.kt.
 * Google Play services keep the sign-in and renew the hour-long token themselves, so no token is stored here:
 * each lookup asks for the current one.
 */
const native = registerPlugin<{
  authorize(options: { interactive: boolean }): Promise<{ token: string }>
  clearToken(options: { token: string }): Promise<void>
}>('GoogleAuth')

const connected = ref(load('google', false))
const expired = ref(load('google-expired', false))
function keep(on: boolean, ended = false) {
  connected.value = on
  expired.value = ended
  save('google', on)
  save('google-expired', ended)
}

async function token() {
  try {
    return (await native.authorize({ interactive: false })).token
  } catch (e) {
    if ((e as { code?: string }).code === 'SIGN_IN_REQUIRED') keep(false, true)
    throw e
  }
}

const REFUSALS: Record<string, string> = {
  CANCELLED: 'Вход в Google отменён.',
  NOT_REGISTERED: 'Google не знает это приложение. Добавьте его в Google Cloud, как описано в README.',
}

export const google = {
  available: Capacitor.isNativePlatform(),
  connected: computed(() => connected.value),
  expired,
  async signIn() {
    try {
      await native.authorize({ interactive: true })
    } catch (e) {
      throw new ApiError(REFUSALS[(e as { code?: string }).code ?? ''] ?? 'Не удалось войти в Google. Проверьте интернет и сервисы Google Play.')
    }
    keep(true)
  },
  /** Forgets the sign-in and, when online, withdraws the permission at Google. */
  async signOut() {
    const current = await token().catch(() => '')
    keep(false)
    if (!current) return
    await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST', mode: 'no-cors', body: new URLSearchParams({ token: current }), signal: AbortSignal.timeout(8000),
    }).catch(() => {})
    await native.clearToken({ token: current }).catch(() => {})
  },
  /** GET with the current token. A token Google refuses is replaced once. */
  async fetch(url: string, signal: AbortSignal) {
    const send = (t: string) => fetch(url, { headers: { Authorization: `Bearer ${t}` }, signal })
    const first = await token()
    const res = await send(first)
    if (res.status !== 401) return res
    await native.clearToken({ token: first })
    return send(await token())
  },
}
