<script setup lang="ts">
import { House, LibraryBig, LoaderCircle, Pause, Play, Radio, Search, SkipForward } from '@lucide/vue'
import { usePlayer } from '@/stores/player'
import CoverArt from './CoverArt.vue'
const player = usePlayer()
const tabs = [
  { to: '/', label: 'Главная', icon: House },
  { to: '/search', label: 'Поиск', icon: Search },
  { to: '/radio', label: 'Радио', icon: Radio },
  { to: '/library', label: 'Моё', icon: LibraryBig },
]
</script>

<template>
  <div class="dock">
    <div v-if="player.current" class="mini">
      <RouterLink to="/player" class="now" aria-label="Открыть плеер">
        <CoverArt :art="player.current.art" class="art" />
        <span class="text">
          <span class="title clip">{{ player.current.title }}</span>
          <span class="artist clip">{{ player.current.artist }}</span>
        </span>
      </RouterLink>
      <button class="icon-btn" :aria-label="player.playing ? 'Пауза' : 'Играть'" @click="player.toggle()">
        <LoaderCircle v-if="player.buffering" class="spin" :size="24" />
        <Pause v-else-if="player.playing" :size="24" fill="currentColor" />
        <Play v-else :size="24" fill="currentColor" />
      </button>
      <button class="icon-btn" aria-label="Следующий" @click="player.next()">
        <SkipForward :size="22" fill="currentColor" />
      </button>
      <i v-if="!player.isLive" class="bar" :style="{ scale: `${player.duration ? player.time / player.duration : 0} 1` }" />
    </div>
    <nav aria-label="Разделы">
      <RouterLink v-for="t in tabs" :key="t.to" :to="t.to">
        <component :is="t.icon" :size="23" />{{ t.label }}
      </RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.dock { position: sticky; bottom: 0; z-index: 5; padding-bottom: var(--safe-bottom); background: linear-gradient(transparent, var(--ground) 44%); }
.mini { position: relative; display: flex; align-items: center; margin: 0 10px 4px; padding: 8px 6px 8px 8px; overflow: hidden; border-radius: 18px; background: var(--raised); box-shadow: 0 10px 30px var(--shade); }
.now { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; }
.art { width: 46px; border-radius: 11px; }
.text { min-width: 0; display: grid; }
.title { font-weight: 600; font-size: 15px; }
.artist { font-size: 13px; color: var(--soft); }
.bar { position: absolute; inset: auto 0 0; height: 3px; background: var(--accent); transform-origin: left; }
.spin { animation: spin 0.9s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
nav { display: grid; grid-template-columns: repeat(4, 1fr); padding: 0 6px; }
nav a { height: 64px; display: grid; place-content: center; justify-items: center; gap: 4px; font-size: 12px; font-weight: 500; color: var(--muted); transition: color 0.15s; }
nav .router-link-active { color: var(--accent); font-weight: 700; }
</style>
