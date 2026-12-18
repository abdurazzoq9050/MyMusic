<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { GENRES, music } from '@/api'
import LoadState from '@/components/LoadState.vue'
import MediaCard from '@/components/MediaCard.vue'
import TrackList from '@/components/TrackList.vue'
import { useTheme } from '@/stores/theme'
import { useAsync } from '@/useAsync'
defineOptions({ name: 'SearchView' })

const query = ref('')
const asked = ref('')
// The catalogue and the full-length source load separately, so a slow one never hides the other.
const hits = useAsync(async () => {
  const q = asked.value
  if (!q) return null
  const [tracks, artists, albums] = await Promise.all([
    music.searchHits(q), music.searchHitArtists(q), music.searchHitAlbums(q),
  ])
  return { tracks, artists, albums }
})
const full = useAsync(async () => (asked.value ? music.searchTracks(asked.value, { limit: 15 }) : null))

let timer: ReturnType<typeof setTimeout> | undefined
watch(query, () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    asked.value = query.value.trim()
    hits.data.value = null
    full.data.value = null
    void hits.reload()
    void full.reload()
  }, 400)
})
onBeforeUnmount(() => clearTimeout(timer))
const nothing = computed(() => {
  const h = hits.data.value
  return h && !h.tracks.length && !h.artists.length && !h.albums.length
})
const theme = useTheme()
</script>

<template>
  <div class="page">
    <h1>Поиск</h1>
    <input v-model="query" class="field search" type="search" enterkeyhint="search" placeholder="Трек, артист или альбом" aria-label="Поиск музыки" />

    <div v-if="!query.trim()" class="genres">
      <RouterLink v-for="(g, i) in GENRES" :key="g.slug" :to="`/chart/${g.slug}`" :style="{ background: theme.tone(i * 3)[2], '--bead': theme.tone(i * 3)[0] }">{{ g.label }}</RouterLink>
    </div>
    <template v-else>
      <LoadState :loading="hits.loading.value || !hits.data.value" :error="hits.error.value" :ready="!!hits.data.value" @retry="hits.reload">
        <p v-if="nothing" class="empty">Ничего не нашлось. Проверьте, как написано название.</p>
        <section v-if="hits.data.value!.artists.length">
          <div class="section-head"><h2>Артисты</h2></div>
          <div class="strip">
            <MediaCard v-for="a in hits.data.value!.artists" :key="a.id" round :art="a.art" :title="a.name" :to="`/artist/${a.id}`" />
          </div>
        </section>
        <section v-if="hits.data.value!.tracks.length" class="section">
          <div class="section-head"><h2>Треки</h2><span class="muted">отрывки 30 секунд</span></div>
          <TrackList :tracks="hits.data.value!.tracks.slice(0, 20)" />
        </section>
        <section v-if="hits.data.value!.albums.length" class="section">
          <div class="section-head"><h2>Альбомы</h2></div>
          <div class="strip">
            <MediaCard v-for="c in hits.data.value!.albums" :key="c.id" :art="c.art" :title="c.title" :subtitle="c.ownerName" :to="`/playlist/${c.id}`" />
          </div>
        </section>
      </LoadState>
      <section v-if="full.data.value?.length" class="section">
        <div class="section-head"><h2>Целиком</h2><span class="muted">независимые артисты</span></div>
        <TrackList :tracks="full.data.value" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.search { margin: 16px 0 20px; }
.genres { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.genres a { display: flex; align-items: end; position: relative; isolation: isolate; overflow: hidden; min-height: 96px; padding: 13px 15px; border-radius: 18px; color: #fff; transition: transform 0.15s; font-weight: 600; line-height: 1.2; }
.genres a:active { transform: scale(0.97); }
.genres a::before { content: ''; position: absolute; z-index: -1; inset: 0; color: var(--bead); background: var(--beads); mask: radial-gradient(circle at 100% 0, #000 22%, transparent 64%); }
</style>
