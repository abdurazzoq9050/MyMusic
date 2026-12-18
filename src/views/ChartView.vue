<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { GENRES, music } from '@/api'
import LoadState from '@/components/LoadState.vue'
import PageBack from '@/components/PageBack.vue'
import PlayActions from '@/components/PlayActions.vue'
import TrackList from '@/components/TrackList.vue'
import { useAsync } from '@/useAsync'

const route = useRoute()
const genre = GENRES.find((g) => g.slug === route.params.slug)
/** Deezer has no separate chart for some of the genres. */
const hasHits = !genre || genre.deezer !== undefined || music.clips.available.value
const full = ref(!hasHits || !!route.query.full)
const { data, error, loading, reload } = useAsync(() =>
  full.value ? music.trending({ genre: genre?.name, limit: 30 }) : music.hits(genre, 100),
)
watch(full, () => {
  data.value = null
  void reload()
})
</script>

<template>
  <div class="page">
    <PageBack />
    <h1>{{ genre?.label ?? 'Чарт' }}</h1>
    <div v-if="hasHits" class="sources" role="group" aria-label="Что показать">
      <button class="chip" :aria-pressed="!full" @click="full = false">Хиты</button>
      <button class="chip" :aria-pressed="full" @click="full = true">Независимые</button>
    </div>
    <LoadState :loading="loading" :error="error" :ready="!!data" @retry="reload">
      <p v-if="!data!.length" class="empty">Здесь пока нет треков. Выберите другой жанр.</p>
      <template v-else><PlayActions :tracks="data!" /><TrackList :tracks="data!" ranked /></template>
    </LoadState>
  </div>
</template>

<style scoped>
.sources { display: flex; gap: 8px; margin: 16px 0; }
</style>
