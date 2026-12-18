<script setup lang="ts">
import { computed, watch } from 'vue'
import { music } from '@/api'
import LoadState from '@/components/LoadState.vue'
import MediaCard from '@/components/MediaCard.vue'
import TrackList from '@/components/TrackList.vue'
import WaveHero from '@/components/WaveHero.vue'
import { trackCount } from '@/format'
import { useLibrary } from '@/stores/library'
import { usePlayer } from '@/stores/player'
import { useAsync } from '@/useAsync'
defineOptions({ name: 'HomeView' })

const library = useLibrary()
const player = usePlayer()
const { available: youtube } = music.clips
const hits = useAsync(() => music.hits(undefined, 10), 'home-hits')
watch(youtube, () => void hits.reload())
const whole = computed(() => youtube.value && (player.whole || hits.data.value?.[0]?.kind === 'video'))
const albums = useAsync(() => music.hitAlbums(), 'home-albums')
const full = useAsync(() => music.trending({ limit: 10 }), 'home-full')
// Not cached on the device: the source's terms allow an hour at most.
const { connected } = music.epidemic
const epidemic = useAsync(async () => (connected.value ? music.epidemic.collections() : []))
watch(connected, () => {
  epidemic.data.value = null
  void epidemic.reload()
})
</script>

<template>
  <div class="page">
    <WaveHero />

    <section v-if="library.history.length" class="section">
      <div class="section-head"><h2>Вы слушали</h2></div>
      <div class="strip">
        <MediaCard
          v-for="t in library.history.slice(0, 12)" :key="t.id"
          :art="t.art" :title="t.title" :subtitle="t.artist" @click="player.play([t])"
        />
      </div>
    </section>

    <section class="section">
      <div class="section-head"><h2>Хиты</h2><RouterLink to="/chart">Весь чарт</RouterLink></div>
      <p class="muted note">{{ whole ? 'Целиком с YouTube' : 'Отрывки по 30 секунд' }}</p>
      <LoadState :loading="hits.loading.value" :error="hits.error.value" :ready="!!hits.data.value" @retry="hits.reload">
        <TrackList :tracks="hits.data.value!" ranked paged />
      </LoadState>
    </section>

    <section class="section">
      <div class="section-head"><h2>Популярные альбомы</h2></div>
      <LoadState :loading="albums.loading.value" :error="albums.error.value" :ready="!!albums.data.value" @retry="albums.reload">
        <div class="strip">
          <MediaCard
            v-for="c in albums.data.value!" :key="c.id" :to="`/playlist/${c.id}`"
            :art="c.art" :title="c.title" :subtitle="c.ownerName"
          />
        </div>
      </LoadState>
    </section>

    <section v-if="!youtube" class="section">
      <div class="section-head"><h2>Целиком</h2><RouterLink to="/chart?full=1">Весь чарт</RouterLink></div>
      <p class="muted note">Полные треки независимых артистов</p>
      <LoadState :loading="full.loading.value" :error="full.error.value" :ready="!!full.data.value" @retry="full.reload">
        <TrackList :tracks="full.data.value!" ranked paged />
      </LoadState>
    </section>

    <section v-if="connected" class="section">
      <div class="section-head"><h2>Epidemic Sound</h2></div>
      <p class="muted note">Подборки с полными треками</p>
      <LoadState :loading="epidemic.loading.value" :error="epidemic.error.value" :ready="!!epidemic.data.value" @retry="epidemic.reload">
        <div class="strip">
          <MediaCard
            v-for="c in epidemic.data.value!" :key="c.id" :to="`/playlist/${c.id}`"
            :art="c.art" :title="c.title" :subtitle="trackCount(c.trackCount)"
          />
        </div>
      </LoadState>
    </section>
  </div>
</template>

<style scoped>
.note { margin: -10px 0 10px; }
</style>
