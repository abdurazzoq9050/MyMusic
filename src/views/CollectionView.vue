<script setup lang="ts">
import { useRoute } from 'vue-router'
import { music } from '@/api'
import ArtGlow from '@/components/ArtGlow.vue'
import CoverArt from '@/components/CoverArt.vue'
import LoadState from '@/components/LoadState.vue'
import PageBack from '@/components/PageBack.vue'
import PlayActions from '@/components/PlayActions.vue'
import TrackList from '@/components/TrackList.vue'
import { trackCount } from '@/format'
import { useLibrary } from '@/stores/library'
import { useAsync } from '@/useAsync'

const id = String(useRoute().params.id)
const library = useLibrary()
const { data, error, loading, reload } = useAsync(async () => {
  const [info, tracks] = await Promise.all([music.collection(id), music.collectionTracks(id)])
  return { info, tracks }
})
</script>

<template>
  <div class="page">
    <PageBack />
    <LoadState :loading="loading" :error="error" :ready="!!data" @retry="reload">
      <ArtGlow :art="data!.info.art" class="glow" />
      <CoverArt :art="data!.info.art" class="art" />
      <h1>{{ data!.info.title }}</h1>
      <p class="by">
        <RouterLink v-if="data!.info.ownerId" :to="`/artist/${data!.info.ownerId}`" class="owner">{{ data!.info.ownerName }}</RouterLink>
        <template v-else>{{ data!.info.ownerName }}</template>,
        {{ trackCount(data!.tracks.length) }}
      </p>
      <PlayActions :tracks="data!.tracks" />
      <button class="btn save" @click="library.toggleCollection(data!.info)">
        {{ library.collections.some((c) => c.id === id) ? 'Убрать из моего' : 'Сохранить в моё' }}
      </button>
      <p v-if="!data!.tracks.length" class="empty">Здесь нет треков, доступных бесплатно.</p>
      <TrackList :tracks="data!.tracks" />
    </LoadState>
  </div>
</template>

<style scoped>
.glow { bottom: auto; height: 520px; }
.art { width: 68%; margin: 0 auto 26px; border-radius: 22px; box-shadow: 0 24px 60px var(--shade); }
.by { margin-top: 8px; color: var(--soft); }
.owner { color: var(--text); font-weight: 600; text-decoration: underline; text-underline-offset: 3px; }
.save { margin-bottom: 18px; }
</style>
