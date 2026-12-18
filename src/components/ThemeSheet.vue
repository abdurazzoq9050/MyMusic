<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { Check, ImagePlus, LoaderCircle } from '@lucide/vue'
import { PHOTO, THEMES, useTheme } from '@/stores/theme'
import { useToast } from '@/stores/toast'
import { useUi } from '@/stores/ui'
const ui = useUi()
const theme = useTheme()
const toast = useToast()
const picker = ref<HTMLInputElement>()
const working = ref(false)

function choosePhoto() {
  if (theme.photo) theme.id = PHOTO
  else picker.value?.click()
}
async function picked(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  // Cleared so that picking the same file again still counts as a change.
  input.value = ''
  if (!file) return
  working.value = true
  try {
    await theme.setPhoto(file)
  } catch {
    ui.themes = false
    toast.show('Не удалось открыть картинку. Выберите файл JPG, PNG или WebP.')
  } finally {
    working.value = false
  }
}
async function remove() {
  try {
    await theme.removePhoto()
  } catch {
    ui.themes = false
    toast.show('Не удалось удалить фото. Попробуйте ещё раз.')
  }
}
const dialog = ref<HTMLDialogElement>()
watch(() => ui.themes, async (open) => {
  await nextTick()
  if (open) dialog.value?.showModal()
})
</script>

<template>
  <dialog v-if="ui.themes" ref="dialog" aria-labelledby="themes-title" @close="ui.themes = false" @click.self="ui.themes = false">
    <div class="sheet">
      <h2 id="themes-title">Тема</h2>
      <div class="grid">
        <button
          v-for="t in THEMES" :key="t.id" class="option" :data-theme="t.id"
          :aria-pressed="t.id === theme.current.id" @click="theme.id = t.id"
        >
          <span class="name">{{ t.label }}</span>
          <Check v-if="t.id === theme.current.id" :size="20" :stroke-width="3" class="check" />
        </button>
        <button class="option own" data-theme="photo" :class="{ filled: theme.photo }" :aria-pressed="theme.current.id === PHOTO" :disabled="working" @click="choosePhoto">
          <img v-if="theme.photo" :src="theme.photo" alt="" />
          <span class="name">Своё фото</span>
          <LoaderCircle v-if="working" :size="22" class="spin" />
          <Check v-else-if="theme.current.id === PHOTO" :size="20" :stroke-width="3" class="check" />
          <ImagePlus v-else-if="!theme.photo" :size="24" />
        </button>
      </div>
      <input ref="picker" type="file" accept="image/*" hidden @change="picked" />
      <div v-if="theme.photo" class="photo-actions">
        <button class="btn" :disabled="working" @click="picker?.click()">Заменить фото</button>
        <button class="btn" :disabled="working" @click="remove">Удалить</button>
      </div>
      <p v-else class="muted hint">Фото останется только на этом устройстве.</p>
    </div>
  </dialog>
</template>

<style scoped>
dialog { width: 100%; max-width: 520px; max-height: 88dvh; margin: auto auto 0; padding: 0; border: 0; border-radius: 28px 28px 0 0; background: var(--surface); color: inherit; animation: rise 0.22s ease-out; }
dialog::backdrop { background: rgb(0 0 0 / 0.45); }
@keyframes rise { from { translate: 0 40%; } }
.sheet { padding: 24px var(--pad) calc(22px + var(--safe-bottom)); }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 16px; }
.option { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: end; justify-content: space-between; height: 92px; padding: 13px 15px; border-radius: 18px; background: var(--ground); box-shadow: inset 0 0 0 1px var(--raised); font-weight: 600; }
.option::before { content: ''; position: absolute; z-index: -1; inset: 0; color: var(--accent); background: var(--beads); mask: radial-gradient(circle at 100% 0, #000 22%, transparent 58%); }
.option[aria-pressed='true'] { box-shadow: inset 0 0 0 3px var(--accent); }
.own { grid-column: span 2; align-items: center; background: var(--raised); }
.own::before { content: none; }
.own.filled { align-items: end; }
.own img { position: absolute; z-index: -2; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.own.filled::after { content: ''; position: absolute; z-index: -1; inset: 0; border-radius: inherit; background: linear-gradient(transparent 20%, rgb(0 0 0 / 0.7)); box-shadow: inherit; }
.photo-actions { display: flex; gap: 10px; margin-top: 12px; }
.photo-actions .btn:first-child { flex: 1; }
.hint { margin-top: 12px; }
.spin { animation: spin 0.9s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
.check { color: var(--accent); }
</style>
