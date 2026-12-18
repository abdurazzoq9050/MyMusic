<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronDown, ExternalLink, LoaderCircle, Pause, Play, RotateCcw, RotateCw } from '@lucide/vue'
import ArtGlow from '@/components/ArtGlow.vue'
import { clock } from '@/format'
import { usePlayer } from '@/stores/player'
import { BUFFERING, clipError, createPlayer, PLAYING, type ClipPlayer } from '@/youtubePlayer'

const route = useRoute()
const router = useRouter()
const music = usePlayer()
const id = String(route.params.id)
const page = `https://www.youtube.com/watch?v=${id}`
const art = [`https://i.ytimg.com/vi/${id}/hqdefault.jpg`]
const close = () => (history.state?.back ? router.back() : router.push('/'))

const frame = useTemplateRef('frame')
const player = shallowRef<ClipPlayer | null>(null)
const playing = ref(false)
const buffering = ref(true)
const error = ref('')
const time = ref(0)
const duration = ref(0)
/** Position under the finger while dragging; the seek happens on release. */
const dragging = ref<number | null>(null)
const position = computed(() => dragging.value ?? time.value)
const value = (e: Event) => Number((e.target as HTMLInputElement).value)
let left = false

function pauseMusic() {
  if (music.playing || music.buffering) music.toggle()
}
function toggle() {
  if (playing.value) player.value?.pauseVideo()
  else player.value?.playVideo()
}
function seek(seconds: number) {
  time.value = Math.min(Math.max(0, seconds), duration.value)
  player.value?.seekTo(time.value, true)
}
function drop(e: Event) {
  seek(value(e))
  dragging.value = null
}

// Music and a clip never sound together: the last one started wins.
watch(() => music.playing, (on) => on && player.value?.pauseVideo())
// YouTube does not allow its videos to go on playing out of sight.
const hide = () => document.hidden && player.value?.pauseVideo()
const ticker = setInterval(() => {
  if (playing.value) time.value = player.value?.getCurrentTime() ?? 0
}, 500)

onMounted(async () => {
  document.addEventListener('visibilitychange', hide)
  pauseMusic()
  // YouTube replaces this element, so Vue must not own it.
  const slot = document.createElement('div')
  frame.value!.append(slot)
  try {
    const made = await createPlayer(slot, id, {
      onReady: () => {
        if (left) return made?.destroy()
        player.value = made
        duration.value = made!.getDuration()
      },
      onStateChange: ({ data }) => {
        playing.value = data === PLAYING
        buffering.value = data === BUFFERING
        if (!playing.value) return
        duration.value = player.value?.getDuration() ?? 0
        pauseMusic()
      },
      onError: ({ data }) => {
        buffering.value = false
        error.value = clipError(data)
      },
      onAutoplayBlocked: () => (buffering.value = false),
    }, () => left)
  } catch (e) {
    buffering.value = false
    error.value = (e as Error).message
  }
})
onBeforeUnmount(() => {
  left = true
  clearInterval(ticker)
  document.removeEventListener('visibilitychange', hide)
  player.value?.destroy()
})
</script>

<template>
  <div class="clip-page">
    <ArtGlow :art="art" />
    <header>
      <button class="icon-btn" aria-label="Закрыть клип" @click="close"><ChevronDown :size="28" /></button>
      <span>Клип</span>
      <a class="icon-btn" :href="page" target="_blank" rel="noreferrer" aria-label="Открыть в YouTube"><ExternalLink :size="22" /></a>
    </header>
    <div v-show="!error" ref="frame" class="frame" />
    <div v-if="error" class="error" role="alert">
      <p>{{ error }}</p>
      <a class="btn primary" :href="page" target="_blank" rel="noreferrer">Открыть в YouTube</a>
    </div>
    <div class="about">
      <h1>{{ route.query.title }}</h1>
      <p>{{ route.query.artist }}</p>
    </div>
    <template v-if="!error">
      <div class="seek">
        <input
          type="range" min="0" :max="duration || 1" step="1" :value="position" aria-label="Перемотка"
          :aria-valuetext="clock(position)" :style="{ '--done': `${(position / (duration || 1)) * 100}%` }"
          @input="dragging = value($event)" @change="drop"
        />
        <div class="times"><span>{{ clock(position) }}</span><span>{{ clock(duration) }}</span></div>
      </div>
      <div class="controls">
        <button class="icon-btn" aria-label="Назад на 10 секунд" @click="seek(time - 10)"><RotateCcw :size="28" /></button>
        <button class="play" :aria-label="playing ? 'Пауза' : 'Играть'" @click="toggle">
          <LoaderCircle v-if="buffering" class="spin" :size="34" />
          <Pause v-else-if="playing" :size="34" fill="currentColor" />
          <Play v-else :size="34" fill="currentColor" />
        </button>
        <button class="icon-btn" aria-label="Вперёд на 10 секунд" @click="seek(time + 10)"><RotateCw :size="28" /></button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.clip-page { position: relative; isolation: isolate; min-height: 100dvh; display: flex; flex-direction: column; padding: calc(10px + var(--safe-top)) 24px calc(32px + var(--safe-bottom)); animation: rise 0.28s cubic-bezier(0.2, 0.8, 0.2, 1); }
@keyframes rise { from { translate: 0 60px; opacity: 0; } }
header { display: flex; justify-content: space-between; align-items: center; margin: 0 -10px; font-size: 14px; font-weight: 500; }
/* YouTube's terms: at least 200 px high and nothing drawn over the player. */
.frame { width: calc(100% + 48px); margin: auto -24px 0; aspect-ratio: 16 / 9; min-height: 200px; background: #000; box-shadow: 0 28px 70px var(--shade); }
.frame :deep(iframe) { display: block; width: 100%; height: 100%; border: 0; }
.error { display: grid; gap: 18px; justify-items: center; margin-top: auto; padding: 40px 0; text-align: center; }
.about { margin-top: 28px; }
h1 { font-size: 25px; line-height: 1.2; overflow-wrap: anywhere; }
.about p { margin-top: 4px; font-size: 17px; color: var(--soft); }
.seek { margin: 18px 0 6px; }
input { display: block; width: 100%; height: 32px; margin: 0; appearance: none; background: none; cursor: pointer; }
input::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(to right, var(--accent) var(--done), color-mix(in srgb, var(--text) 24%, transparent) var(--done)); }
input::-webkit-slider-thumb { appearance: none; width: 18px; height: 18px; margin-top: -6px; border-radius: 50%; background: var(--text); }
.times { display: flex; justify-content: space-between; font-size: 13px; color: var(--soft); font-variant-numeric: tabular-nums; }
.controls { display: flex; align-items: center; justify-content: center; gap: 34px; margin: 12px 0 auto; }
.play { width: 82px; height: 82px; border-radius: 50%; display: grid; place-items: center; background: var(--text); color: var(--ground); transition: transform 0.15s; }
.play:active { transform: scale(0.94); }
.spin { animation: spin 0.9s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
/* On its side the phone shows the clip alone. */
@media (orientation: landscape) and (max-height: 520px) {
  .frame { position: fixed; z-index: 10; inset: 0; width: 100vw; height: 100dvh; margin: 0; aspect-ratio: auto; }
}
</style>
