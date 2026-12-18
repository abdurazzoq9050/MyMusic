<script setup lang="ts">
import { Play, Shuffle } from '@lucide/vue'
import type { Track } from '@/api'
import { usePlayer } from '@/stores/player'
const props = defineProps<{ tracks: Track[] }>()
const player = usePlayer()
function play(shuffle: boolean) {
  if (player.shuffle !== shuffle) player.toggleShuffle()
  player.play(props.tracks, shuffle ? Math.floor(Math.random() * props.tracks.length) : 0)
}
</script>

<template>
  <div class="hero-actions">
    <button class="btn primary" :disabled="!tracks.length" @click="play(false)"><Play :size="18" fill="currentColor" />Слушать</button>
    <button class="btn" :disabled="!tracks.length" @click="play(true)"><Shuffle :size="18" />Вперемешку</button>
  </div>
</template>
