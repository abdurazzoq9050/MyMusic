<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useFiles } from '@/stores/files'
const files = useFiles()
const props = defineProps<{ art: string[]; round?: boolean }>()
/** A raspberry: rows of 2, 3, 2 and 1 drupelets. */
const BEADS = [[12, 8.5], [20, 8.5], [8, 15.4], [16, 15.4], [24, 15.4], [12, 22.3], [20, 22.3], [16, 29.2]].map(([x, y]) => [x!, y! - 2.8])
const attempt = ref(0)
// Each failed image moves on to the next mirror, then to the drawn placeholder.
const src = computed(() => {
  const url = props.art[attempt.value]
  return url?.startsWith('cover:') ? files.covers.get(url) : url
})
watch(() => props.art[0], () => (attempt.value = 0))
</script>

<template>
  <span class="cover" :class="{ round }">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle v-for="[x, y] in BEADS" :key="`${x}-${y}`" :cx="x" :cy="y" r="3.4" />
    </svg>
    <img v-if="src" :key="src" :src="src" alt="" loading="lazy" decoding="async" @error="attempt++" />
  </span>
</template>

<style scoped>
.cover { position: relative; display: block; aspect-ratio: 1; flex: none; overflow: hidden; border-radius: 12px; background: var(--surface); }
.round { border-radius: 50%; }
img, svg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
svg { scale: 0.62; }
circle { fill: var(--accent); opacity: 0.55; }
</style>
