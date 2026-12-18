<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Clapperboard, Heart, ListEnd, ListPlus, ListStart, LoaderCircle, Play, Plus, Trash2, UserRound } from '@lucide/vue'
import { music } from '@/api'
import { useFiles } from '@/stores/files'
import { useLibrary } from '@/stores/library'
import { usePlayer } from '@/stores/player'
import { useToast } from '@/stores/toast'
import { useUi } from '@/stores/ui'
import { useFullVersion } from '@/useFullVersion'
import CoverArt from './CoverArt.vue'

const { available: hasClips } = music.clips
const ui = useUi()
const player = usePlayer()
const library = useLibrary()
const files = useFiles()
const full = useFullVersion()
const toast = useToast()
const router = useRouter()
const dialog = ref<HTMLDialogElement>()
const choosing = ref(false)
const name = ref('')

watch(() => ui.menu, async (track) => {
  choosing.value = false
  name.value = ''
  await nextTick()
  if (track) dialog.value?.showModal()
})
function close() {
  ui.menu = null
}
function act(fn: () => void) {
  fn()
  close()
}
function addTo(id: string) {
  const added = library.addToPlaylist(id, ui.menu!)
  toast.show(added ? 'Добавлено в плейлист' : 'Этот трек уже в плейлисте')
  close()
}
function create() {
  library.createPlaylist(name.value, [ui.menu!])
  toast.show('Плейлист создан')
  close()
}
async function openYouTube() {
  await full.openYouTube(ui.menu!)
  close()
}
async function openClip() {
  await full.openClip(ui.menu!)
  close()
}
async function removeFile() {
  const { id } = ui.menu!
  close()
  try {
    await files.remove(id)
    library.forget(id)
    toast.show('Файл удалён из razzmuzz')
  } catch {
    toast.show('Не удалось удалить файл. Попробуйте ещё раз.')
  }
}
function openArtist(id: string) {
  close()
  void router.push(`/artist/${id}`)
}
</script>

<template>
  <dialog v-if="ui.menu" ref="dialog" :aria-label="ui.menu.title" @close="close" @click.self="close">
    <div class="sheet">
      <div class="head">
        <CoverArt :art="ui.menu.art" class="art" />
        <div class="text">
          <strong class="clip">{{ ui.menu.title }}</strong>
          <span class="muted clip">{{ ui.menu.artist }}</span>
        </div>
      </div>
      <template v-if="!choosing">
        <button class="item" @click="act(() => library.toggleLike(ui.menu!))">
          <Heart :size="22" :fill="library.isLiked(ui.menu.id) ? 'currentColor' : 'none'" />
          {{ library.isLiked(ui.menu.id) ? 'Убрать из любимого' : 'В любимое' }}
        </button>
        <template v-if="ui.menu.kind !== 'station'">
          <button class="item" @click="act(() => player.playNext(ui.menu!))"><ListStart :size="22" />Играть следующим</button>
          <button class="item" @click="act(() => player.addToQueue(ui.menu!))"><ListEnd :size="22" />В конец очереди</button>
          <button class="item" @click="choosing = true"><ListPlus :size="22" />Добавить в плейлист</button>
          <button v-if="ui.menu.artistId" class="item" @click="openArtist(ui.menu.artistId)"><UserRound :size="22" />К артисту</button>
          <button v-if="hasClips" class="item" :disabled="!!full.opening.value" @click="openClip">
            <LoaderCircle v-if="full.opening.value === 'clip'" class="spin" :size="22" /><Clapperboard v-else :size="22" />Клип
          </button>
        </template>
        <button v-if="ui.menu.kind === 'file'" class="item" @click="removeFile"><Trash2 :size="22" />Удалить файл из razzmuzz</button>
        <template v-if="ui.menu.kind === 'preview' || ui.menu.kind === 'video'">
          <button v-if="hasClips && !player.whole && ui.menu.kind === 'preview'" class="item" @click="act(() => player.playWhole(ui.menu!))"><Play :size="22" />Слушать целиком</button>
          <button class="item" :disabled="!!full.opening.value" @click="openYouTube">
            <LoaderCircle v-if="full.opening.value === 'youtube'" class="spin" :size="22" /><Play v-else :size="22" />Открыть в YouTube
          </button>
        </template>
      </template>
      <template v-else>
        <form class="new" @submit.prevent="create">
          <input v-model="name" class="field" placeholder="Новый плейлист" aria-label="Название нового плейлиста" maxlength="80" />
          <button class="btn primary" aria-label="Создать плейлист"><Plus :size="22" /></button>
        </form>
        <button v-for="p in library.playlists" :key="p.id" class="item" @click="addTo(p.id)">
          <ListPlus :size="22" /><span class="clip">{{ p.title }}</span>
        </button>
      </template>
    </div>
  </dialog>
</template>

<style scoped>
dialog { width: 100%; max-width: 520px; max-height: 80dvh; margin: auto auto 0; padding: 0; border: 0; border-radius: 28px 28px 0 0; background: var(--surface); color: inherit; animation: rise 0.22s ease-out; }
dialog::backdrop { background: rgb(0 0 0 / 0.5); }
@keyframes rise { from { translate: 0 40%; } }
.sheet { padding: 20px var(--pad) calc(16px + var(--safe-bottom)); }
.head { display: flex; gap: 12px; align-items: center; margin-bottom: 10px; }
.art { width: 58px; }
.new .field, .new .btn { border-radius: 16px; }
.new .field { background: var(--raised); }
.text { min-width: 0; display: grid; }
.item { display: flex; align-items: center; gap: 16px; width: 100%; min-height: 52px; font-weight: 500; }
.spin { animation: spin 0.9s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
.new { display: flex; gap: 8px; margin: 8px 0; }
</style>
