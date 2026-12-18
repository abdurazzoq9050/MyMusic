<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { X } from '@lucide/vue'
import PageBack from '@/components/PageBack.vue'
import PlayActions from '@/components/PlayActions.vue'
import TrackRow from '@/components/TrackRow.vue'
import { trackCount } from '@/format'
import { useLibrary } from '@/stores/library'
import { usePlayer } from '@/stores/player'

const id = String(useRoute().params.id)
const router = useRouter()
const library = useLibrary()
const player = usePlayer()
const playlist = computed(() => library.playlists.find((p) => p.id === id))
const confirming = ref(false)
function remove() {
  library.deletePlaylist(id)
  void router.replace('/library')
}
</script>

<template>
  <div class="page">
    <PageBack />
    <p v-if="!playlist" class="empty">Этого плейлиста нет на телефоне.</p>
    <template v-else>
      <input v-model="playlist.title" class="name" aria-label="Название плейлиста" maxlength="80" />
      <p class="muted">{{ trackCount(playlist.tracks.length) }}</p>
      <PlayActions v-if="playlist.tracks.length" :tracks="playlist.tracks" />
      <p v-else class="empty">Найдите трек, откройте его меню и выберите «Добавить в плейлист».</p>
      <ul>
        <TrackRow v-for="(t, i) in playlist.tracks" :key="t.id" :track="t" @play="player.play(playlist.tracks, i)">
          <button class="icon-btn" :aria-label="`Убрать ${t.title} из плейлиста`" @click="playlist.tracks.splice(i, 1)"><X :size="18" /></button>
        </TrackRow>
      </ul>
      <div class="hero-actions">
        <button v-if="!confirming" class="btn" @click="confirming = true">Удалить плейлист</button>
        <template v-else>
          <button class="btn primary" @click="remove">Удалить навсегда</button>
          <button class="btn" @click="confirming = false">Оставить</button>
        </template>
      </div>
    </template>
  </div>
</template>

<style scoped>
.name { width: 100%; border: 0; border-bottom: 2px solid var(--raised); background: none; padding: 4px 0; font: 700 28px/1.2 var(--display); }
.name:focus { outline: none; border-color: var(--accent); }
</style>
