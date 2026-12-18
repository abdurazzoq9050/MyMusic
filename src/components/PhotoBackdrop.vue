<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { usePlayer } from '@/stores/player'
import { useTheme } from '@/stores/theme'
const theme = useTheme()
const player = usePlayer()
const img = ref<HTMLImageElement>()
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
let motion: Animation | undefined

/** The picture breathes while music plays, and settles from wherever it is when it stops. */
function breathe() {
  const el = img.value
  if (!el || still) return
  const from = getComputedStyle(el).scale
  motion?.cancel()
  motion = player.playing
    ? el.animate({ scale: ['1', '1.07'] }, { duration: 1100, easing: 'ease-in-out', direction: 'alternate', iterations: Infinity })
    : el.animate({ scale: [from === 'none' ? '1' : from, '1'] }, { duration: 500, easing: 'ease-out' })
}
watch([() => player.playing, img], breathe)
onMounted(breathe)
onBeforeUnmount(() => motion?.cancel())
</script>

<template>
  <div v-if="theme.photo" class="photo" aria-hidden="true"><img ref="img" :src="theme.photo" alt="" /></div>
</template>

<style scoped>
.photo { position: absolute; z-index: -1; inset: 0; overflow: hidden; pointer-events: none; }
img { display: block; width: 100%; height: 100%; object-fit: cover; }
.photo::after { content: ''; position: absolute; inset: 0; background: var(--photo-veil); }
</style>
