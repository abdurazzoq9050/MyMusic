<script setup lang="ts">
import type { Track } from '@/api'
import { usePlayer } from '@/stores/player'
import TrackRow from './TrackRow.vue'
defineProps<{
  tracks: Track[]
  /** Show chart positions. */
  ranked?: boolean
  /** Lay rows out in side-by-side columns of five. */
  paged?: boolean
}>()
const player = usePlayer()
</script>

<template>
  <ul :class="{ paged }">
    <TrackRow v-for="(t, i) in tracks" :key="t.id" :track="t" :rank="ranked ? i + 1 : undefined" @play="player.play(tracks, i)" />
  </ul>
</template>

<style scoped>
.paged { display: grid; grid-auto-flow: column; grid-template-rows: repeat(5, auto); grid-auto-columns: 88%; column-gap: 22px; overflow-x: auto; scrollbar-width: none; scroll-snap-type: x mandatory; margin: 0 calc(-1 * var(--pad)); padding: 0 var(--pad); scroll-padding: var(--pad); }
.paged > * { min-width: 0; margin-right: 0; scroll-snap-align: start; }
</style>
