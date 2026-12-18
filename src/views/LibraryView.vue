<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { FolderPlus, Link, Palette, Plus, Settings } from '@lucide/vue'
import MediaCard from '@/components/MediaCard.vue'
import PlayActions from '@/components/PlayActions.vue'
import TrackList from '@/components/TrackList.vue'
import { trackCount } from '@/format'
import { useExternal } from '@/stores/external'
import { useFiles } from '@/stores/files'
import { useLibrary } from '@/stores/library'
import { useToast } from '@/stores/toast'
import { useUi } from '@/stores/ui'
defineOptions({ name: 'LibraryView' })

const library = useLibrary()
const router = useRouter()
const ui = useUi()
const files = useFiles()
const external = useExternal()
const toast = useToast()
const picker = ref<HTMLInputElement>()
const TABS = [['tracks', 'Треки'], ['files', 'Файлы'], ['playlists', 'Плейлисты'], ['artists', 'Артисты'], ['stations', 'Радио'], ['history', 'История']] as const
const tab = ref<(typeof TABS)[number][0]>('tracks')
const title = ref('')
function create() {
  const playlist = library.createPlaylist(title.value)
  title.value = ''
  void router.push(`/my/${playlist.id}`)
}
async function addFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const chosen = [...(input.files ?? [])]
  // Cleared so that picking the same file again still counts as a change.
  input.value = ''
  if (!chosen.length) return
  const { added, repeated, failed, full } = await files.add(chosen)
  const parts = [
    added && `Добавлено: ${added}`,
    repeated && `уже были: ${repeated}`,
    failed && `не удалось прочитать: ${failed}`,
    full && 'на устройстве закончилось место',
  ].filter(Boolean).join(', ')
  toast.show(parts.charAt(0).toUpperCase() + parts.slice(1))
}
</script>

<template>
  <div class="page">
    <header><h1>Моё</h1><button class="icon-btn" aria-label="Выбрать тему" @click="ui.themes = true"><Palette :size="23" /></button><RouterLink to="/settings" class="icon-btn" aria-label="Настройки"><Settings :size="23" /></RouterLink></header>
    <div class="strip tabs" role="group" aria-label="Раздел">
      <button v-for="[id, label] in TABS" :key="id" class="chip" :aria-pressed="tab === id" @click="tab = id">{{ label }}</button>
    </div>

    <template v-if="tab === 'tracks'">
      <template v-if="library.liked.length"><PlayActions :tracks="library.liked" /><TrackList :tracks="library.liked" /></template>
      <div v-else class="empty">
        <p>Здесь будут любимые треки. Нажмите на сердце в плейере, и волна начнёт подстраиваться под вас.</p>
        <RouterLink to="/" class="btn primary">Включить волну</RouterLink>
      </div>
    </template>

    <template v-else-if="tab === 'files'">
      <input ref="picker" type="file" accept="audio/*" multiple hidden @change="addFiles" />
      <PlayActions v-if="files.tracks.length" :tracks="files.tracks" />
      <p v-else class="about">Добавьте музыку с телефона. Она играет целиком, в фоне и без интернета, а в поиске и чартах заменит отрывки тех же песен.</p>
      <button class="btn add" :class="{ primary: !files.tracks.length }" :disabled="!!files.progress" @click="picker?.click()">
        <FolderPlus :size="20" />{{ files.progress ? `Добавляем: ${files.progress.done} из ${files.progress.total}` : 'Добавить файлы' }}
      </button>
      <button v-if="external.available" class="btn add link" @click="ui.importing = true"><Link :size="20" />По ссылке</button>
      <TrackList :tracks="files.tracks" />
    </template>

    <template v-else-if="tab === 'playlists'">
      <form class="new" @submit.prevent="create">
        <input v-model="title" class="field" placeholder="Новый плейлист" aria-label="Название нового плейлиста" maxlength="80" />
        <button class="btn primary" aria-label="Создать плейлист"><Plus :size="22" /></button>
      </form>
      <div class="grid">
        <MediaCard v-for="p in library.playlists" :key="p.id" :art="p.tracks[0]?.art ?? []" :title="p.title" :subtitle="trackCount(p.tracks.length)" :to="`/my/${p.id}`" />
        <MediaCard v-for="c in library.collections" :key="c.id" :art="c.art" :title="c.title" :subtitle="c.ownerName" :to="`/playlist/${c.id}`" />
      </div>
    </template>

    <template v-else-if="tab === 'artists'">
      <div v-if="library.artists.length" class="grid">
        <MediaCard v-for="a in library.artists" :key="a.id" round :art="a.art" :title="a.name" :to="`/artist/${a.id}`" />
      </div>
      <p v-else class="empty">Подпишитесь на артиста на его странице, и он появится здесь.</p>
    </template>

    <template v-else-if="tab === 'stations'">
      <TrackList v-if="library.stations.length" :tracks="library.stations" />
      <div v-else class="empty"><p>Любимые станции будут здесь.</p><RouterLink to="/radio" class="btn primary">Найти станцию</RouterLink></div>
    </template>

    <template v-else>
      <template v-if="library.history.length">
        <TrackList :tracks="library.history" />
        <button class="btn clear" @click="library.history = []">Очистить историю</button>
      </template>
      <p v-else class="empty">Вы ещё ничего не слушали.</p>
    </template>
  </div>
</template>

<style scoped>
header { display: flex; align-items: center; margin-right: -10px; }
header h1 { flex: 1; }
.tabs { gap: 8px; margin-top: 16px; margin-bottom: 18px; }
.new { display: flex; gap: 8px; margin-bottom: 18px; }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 14px; }
.grid > * { width: auto; }
.about { margin: 20px 0 18px; }
.add { margin-bottom: 14px; }
.link { margin-left: 8px; }
.clear { margin-top: 20px; }
</style>
