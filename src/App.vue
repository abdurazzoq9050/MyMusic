<script setup lang="ts">
import BottomDock from './components/BottomDock.vue'
import ImportSheet from './components/ImportSheet.vue'
import ThemeSheet from './components/ThemeSheet.vue'
import TrackSheet from './components/TrackSheet.vue'
import { watch } from 'vue'
import { useRouter } from 'vue-router'
import { usePlayer } from './stores/player'
import { useTheme } from './stores/theme'
import { useToast } from './stores/toast'
const toast = useToast()
useTheme()
const player = usePlayer()
const router = useRouter()
// A video plays only on the player screen.
watch(() => player.wantsScreen, (on) => on && void router.push('/player'))
const TABS = ['HomeView', 'SearchView', 'RadioView', 'LibraryView']
</script>

<template>
  <div class="app">
    <main>
      <RouterView v-slot="{ Component, route }">
        <KeepAlive :include="TABS"><component :is="Component" :key="route.path" /></KeepAlive>
      </RouterView>
    </main>
    <BottomDock v-if="!$route.meta.full" />
    <TrackSheet />
    <ThemeSheet />
    <ImportSheet />
    <p class="toast" role="status" :class="{ on: toast.message }">{{ toast.message }}</p>
  </div>
</template>

<style scoped>
.app { min-height: 100dvh; display: flex; flex-direction: column; }
/* Keeps the phone's clock and battery icons readable over scrolled content. */
.app::before { content: ''; position: fixed; z-index: 6; inset: 0 0 auto; height: var(--safe-top); background: color-mix(in srgb, var(--ground) 80%, transparent); }
main { flex: 1; min-width: 0; }
.toast { position: fixed; z-index: 20; left: 50%; bottom: calc(var(--dock) + 84px); translate: -50% 12px; width: max-content; max-width: min(88vw, 460px); padding: 12px 18px; border-radius: 16px; background: var(--text); color: var(--ground); font-weight: 600; opacity: 0; pointer-events: none; transition: opacity 0.2s, translate 0.2s; }
.toast.on { opacity: 1; translate: -50% 0; }
</style>
