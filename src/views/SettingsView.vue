<script setup lang="ts">
import { ref } from 'vue'
import { music } from '@/api'
import PageBack from '@/components/PageBack.vue'
import { useToast } from '@/stores/toast'

const toast = useToast()
const { epidemic, google } = music
const { connected: hasEpidemic } = epidemic
const { connected: hasGoogle, expired: googleExpired } = google

const key = ref('')
/** The service being connected, and what went wrong with the last one. */
const busy = ref('')
const failed = ref({ service: '', message: '' })

async function run(service: string, work: () => Promise<void>, done = '') {
  if (busy.value) return
  busy.value = service
  failed.value = { service: '', message: '' }
  try {
    await work()
    if (done) toast.show(done)
  } catch (e) {
    failed.value = { service, message: (e as Error).message }
  } finally {
    busy.value = ''
  }
}
const connectEpidemic = () => run('epidemic', async () => {
  await epidemic.connect(key.value.trim())
  key.value = ''
}, 'Epidemic Sound подключён')
function disconnectEpidemic() {
  epidemic.disconnect()
  toast.show('Ключ удалён с устройства')
}
const signInGoogle = () => run('google', google.signIn, 'Вход в Google выполнен')
const signOutGoogle = () => run('google', google.signOut, 'Вы вышли из Google')
</script>

<template>
  <div class="page">
    <PageBack />
    <h1>Настройки</h1>

    <section class="section">
      <h2>YouTube</h2>
      <template v-if="hasGoogle">
        <p>Вход выполнен. Песни играют целиком.</p>
        <button class="btn" :disabled="!!busy" @click="signOutGoogle">Выйти</button>
      </template>
      <template v-else-if="google.available">
        <p v-if="googleExpired">Вход закончился. Войдите ещё раз.</p>
        <button class="btn primary" :disabled="!!busy" @click="signInGoogle">{{ busy === 'google' ? 'Входим…' : 'Войти через Google' }}</button>
      </template>
      <p v-else>Вход через Google работает в приложении на телефоне.</p>
      <p v-if="failed.service === 'google'" role="alert">{{ failed.message }}</p>
      <p class="muted">
        Войдите, чтобы песни играли целиком: видео из YouTube встаёт на место обложки в плеере. Так же находятся клипы.
        Приложение получает доступ только на чтение. В день хватает примерно на 100 новых песен.
      </p>
    </section>

    <section class="section">
      <h2>Epidemic Sound</h2>
      <template v-if="hasEpidemic">
        <p>Подключён. Треки есть в поиске, а подборки на главной.</p>
        <button class="btn" @click="disconnectEpidemic">Удалить ключ</button>
      </template>
      <form v-else @submit.prevent="connectEpidemic">
        <label for="epidemic-key">Ключ API</label>
        <input
          id="epidemic-key" v-model="key" class="field" type="password" placeholder="epidemic_live_…" required
          autocomplete="off" autocapitalize="off" spellcheck="false" :disabled="!!busy" aria-describedby="epidemic-about"
        />
        <button class="btn primary" :disabled="!!busy">{{ busy === 'epidemic' ? 'Проверяем…' : 'Подключить' }}</button>
      </form>
      <p v-if="failed.service === 'epidemic'" role="alert">{{ failed.message }}</p>
      <p id="epidemic-about" class="muted">
        Ключ выдают на <a href="https://developers.epidemicsound.com/portal/signin/" target="_blank" rel="noreferrer">сайте Epidemic Sound</a>, войти там можно через Google.
        Он хранится только на этом устройстве и отправляется только в Epidemic Sound. На бесплатном тарифе каждый запуск трека расходует кредиты.
      </p>
    </section>
  </div>
</template>

<style scoped>
.section { display: grid; gap: 14px; justify-items: start; }
form { display: grid; gap: 10px; justify-items: start; width: 100%; }
label { font-weight: 600; }
a { color: var(--accent); text-decoration: underline; }
</style>
