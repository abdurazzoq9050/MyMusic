<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { clock } from '@/format'
import { useExternal } from '@/stores/external'
import { usePlayer } from '@/stores/player'
import { useUi } from '@/stores/ui'
const ui = useUi()
const external = useExternal()
const player = usePlayer()
const dialog = ref<HTMLDialogElement>()
const link = ref('')

async function open() {
  const track = await external.open(link.value)
  if (!track) return
  player.play([track])
  link.value = ''
  ui.importing = false
}
function playAlbum(at: number) {
  player.play(external.albumTracks(), at)
  ui.importing = false
}
watch(() => ui.importing, async (shown) => {
  await nextTick()
  if (shown) dialog.value?.showModal()
})
</script>

<template>
  <dialog v-if="ui.importing" ref="dialog" aria-labelledby="import-title" @close="ui.importing = false" @click.self="ui.importing = false">
    <div class="sheet">
      <h2 id="import-title">Музыка по ссылке</h2>
      <p class="muted">Свободная музыка из коллекций Netlabels и LibriVox на archive.org и с commons.wikimedia.org. Играет онлайн, на телефон не скачивается.</p>
      <form @submit.prevent="open">
        <input v-model="link" class="field" type="url" inputmode="url" placeholder="https://archive.org/details/…" aria-label="Ссылка на запись" :disabled="external.busy" required />
        <button v-if="external.busy" type="button" class="btn" @click="external.cancel()">Отменить</button>
        <button v-else class="btn primary">Слушать</button>
      </form>
      <p v-if="external.busy" role="status" class="state">Проверяем лицензию…</p>
      <p v-else-if="external.error" role="alert" class="state">{{ external.error }}</p>
      <template v-if="external.album && !external.busy">
        <h3>{{ external.album.title }}</h3>
        <button v-for="(t, i) in external.album.tracks" :key="t.url" class="item" @click="playAlbum(i)">
          <span class="clip">{{ t.title }}</span><span v-if="t.duration" class="muted">{{ clock(t.duration) }}</span>
        </button>
      </template>
    </div>
  </dialog>
</template>

<style scoped>
dialog { width: 100%; max-width: 520px; max-height: 88dvh; margin: auto auto 0; padding: 0; border: 0; border-radius: 28px 28px 0 0; background: var(--surface); color: inherit; animation: rise 0.22s ease-out; }
dialog::backdrop { background: rgb(0 0 0 / 0.5); }
@keyframes rise { from { translate: 0 40%; } }
.sheet { padding: 24px var(--pad) calc(22px + var(--safe-bottom)); }
h2 + p { margin-top: 8px; }
h3 { margin: 22px 0 6px; font-size: 16px; }
form { display: flex; gap: 8px; margin-top: 16px; }
form .field { flex: 1; min-width: 0; background: var(--raised); border-radius: 16px; }
form .btn { border-radius: 16px; }
.state { margin-top: 12px; }
.item { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 48px; font-weight: 500; text-align: left; }
</style>
