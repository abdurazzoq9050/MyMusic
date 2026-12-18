<script setup lang="ts">
import CoverArt from './CoverArt.vue'
/** The cover, blurred into a backdrop, so the screen takes on the music's colours. */
defineProps<{ art: string[] }>()
</script>

<template>
  <div class="glow" aria-hidden="true"><CoverArt :art="art" class="img" /></div>
</template>

<style scoped>
.glow { position: absolute; z-index: -1; inset: 0; overflow: hidden; pointer-events: none; }
.img { position: absolute; inset: 0; width: 100%; height: 100%; aspect-ratio: auto; border-radius: 0; scale: 1.35; filter: blur(48px) saturate(1.6) brightness(var(--glow-light)); }
.glow::after { content: ''; position: absolute; inset: 0; background: linear-gradient(color-mix(in srgb, var(--ground) var(--veil), transparent), color-mix(in srgb, var(--ground) var(--veil-mid), transparent) 58%, var(--ground)); }
</style>
