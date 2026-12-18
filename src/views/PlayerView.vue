<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { ChevronDown, EllipsisVertical, Heart, LoaderCircle, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, X } from '@lucide/vue'
import { useRouter } from 'vue-router'
import { music } from '@/api'
import ArtGlow from '@/components/ArtGlow.vue'
import CoverArt from '@/components/CoverArt.vue'
import PhotoBackdrop from '@/components/PhotoBackdrop.vue'
import TrackRow from '@/components/TrackRow.vue'
import { clock } from '@/format'
import { useFiles } from '@/stores/files'
import { useLibrary } from '@/stores/library'
import { usePlayer } from '@/stores/player'
import { useTheme } from '@/stores/theme'
import { useUi } from '@/stores/ui'
import { useFullVersion } from '@/useFullVersion'

const { available: hasClips } = music.clips
const player = usePlayer()
const library = useLibrary()
const ui = useUi()
const files = useFiles()
const full = useFullVersion()
const theme = useTheme()
const router = useRouter()
const close = () => (history.state?.back ? router.back() : router.push('/'))

const screen = useTemplateRef('screen')
onMounted(() => player.setScreen(screen.value))
onBeforeUnmount(() => player.setScreen(null))

/** Position under the finger while dragging; the seek happens on release. */
const dragging = ref<number | null>(null)
const position = computed(() => dragging.value ?? player.time)
const value = (e: Event) => Number((e.target as HTMLInputElement).value)
function drop(e: Event) {
  player.seek(value(e))
  dragging.value = null
}
const upcoming = computed(() =>
  player.queue.slice(player.index + 1, player.index + 51).map((track, i) => ({ track, at: player.index + 1 + i })),
)
const repeatLabel = computed(() => ({ off: 'Повтор выключен', all: 'Повтор очереди', one: 'Повтор трека' })[player.repeat])
</script>

<template>
  <div class="player">
    <section class="now">
      <PhotoBackdrop v-if="theme.current.id === 'photo'" class="photo" />
      <ArtGlow v-else-if="player.current" :art="player.current.art" />
      <header>
        <button class="icon-btn" aria-label="Свернуть плеер" @click="close"><ChevronDown :size="28" /></button>
        <span v-if="player.wave">Моя волна: {{ player.wave.label.toLowerCase() }}</span>
        <button class="icon-btn" aria-label="Действия с треком" :disabled="!player.current" @click="ui.menu = player.current"><EllipsisVertical :size="22" /></button>
      </header>
      <div v-show="player.video" ref="screen" class="screen" />
      <template v-if="player.current">
        <CoverArt v-show="!player.video" :art="player.current.art" class="art" :class="{ resting: !player.playing && !player.buffering }" />
        <div class="meta">
          <div class="text">
            <h1 class="clip">{{ player.current.title }}</h1>
            <RouterLink v-if="player.current.artistId" :to="`/artist/${player.current.artistId}`" class="clip artist">{{ player.current.artist }}</RouterLink>
            <span v-else class="clip artist">{{ player.current.artist }}</span>
          </div>
          <button class="icon-btn" :aria-pressed="library.isLiked(player.current.id)" aria-label="В любимое" @click="library.toggleLike(player.current)">
            <Heart :size="28" :fill="library.isLiked(player.current.id) ? 'currentColor' : 'none'" />
          </button>
        </div>
        <p v-if="player.isLive" class="live">В прямом эфире</p>
        <div v-else class="seek">
          <input
            type="range" min="0" :max="player.duration || 1" step="1" :value="position" aria-label="Перемотка"
            :aria-valuetext="clock(position)" :style="{ '--done': `${(position / (player.duration || 1)) * 100}%` }"
            @input="dragging = value($event)" @change="drop"
          />
          <div class="times"><span>{{ clock(position) }}</span><span>{{ clock(player.duration) }}</span></div>
        </div>
        <p v-if="player.stream" class="source">
          <span>Целиком:</span>
          <a :href="player.stream.page" target="_blank" rel="noreferrer">{{ player.stream.source }}</a>
          <template v-if="player.stream.license">
            <a v-if="player.stream.license.url" :href="player.stream.license.url" target="_blank" rel="noreferrer">{{ player.stream.license.name }}</a>
            <span v-else>{{ player.stream.license.name }}</span>
          </template>
        </p>
        <div v-else-if="player.video" class="source video">
          <div class="kinds" role="group" aria-label="Что играть">
            <button class="chip" :aria-pressed="!player.isClip" @click="player.setClip(false)">Песня</button>
            <button class="chip" :aria-pressed="player.isClip" @click="player.setClip(true)">Клип</button>
          </div>
          <a :href="`https://www.youtube.com/watch?v=${player.video}`" target="_blank" rel="noreferrer">YouTube</a>
          <button v-if="player.current.kind === 'preview'" class="previews" @click="player.setWhole(false)">Вернуть отрывки</button>
        </div>
        <div v-else-if="player.current.kind === 'preview' && !files.match(player.current)" class="full">
          <span>Отрывок 30 секунд</span>
          <button v-if="hasClips" class="btn primary" @click="player.playWhole(player.current)">Слушать целиком</button>
          <RouterLink v-else to="/settings" class="btn primary">Слушать целиком</RouterLink>
          <button class="btn" :disabled="!!full.opening.value" @click="full.openYouTube(player.current)">{{ full.opening.value === 'youtube' ? 'Ищем…' : 'YouTube' }}</button>
          <button v-if="hasClips" class="btn" :disabled="!!full.opening.value" @click="full.openClip(player.current)">{{ full.opening.value === 'clip' ? 'Ищем…' : 'Клип' }}</button>
        </div>
        <div class="controls">
          <button class="icon-btn mode" :aria-pressed="player.shuffle" aria-label="Вперемешку" @click="player.toggleShuffle()"><Shuffle :size="22" /></button>
          <button class="icon-btn" aria-label="Предыдущий" @click="player.previous()"><SkipBack :size="30" fill="currentColor" /></button>
          <button class="play" :aria-label="player.playing ? 'Пауза' : 'Играть'" @click="player.toggle()">
            <LoaderCircle v-if="player.buffering" class="spin" :size="34" />
            <Pause v-else-if="player.playing" :size="34" fill="currentColor" />
            <Play v-else :size="34" fill="currentColor" />
          </button>
          <button class="icon-btn" aria-label="Следующий" @click="player.next()"><SkipForward :size="30" fill="currentColor" /></button>
          <button class="icon-btn mode" :aria-pressed="player.repeat !== 'off'" :aria-label="repeatLabel" @click="player.cycleRepeat()">
            <Repeat1 v-if="player.repeat === 'one'" :size="22" /><Repeat v-else :size="22" />
          </button>
        </div>
      </template>
      <p v-else class="nothing">Сейчас ничего не играет.</p>
    </section>
    <section v-if="upcoming.length" class="queue">
      <h2>Дальше в очереди</h2>
      <ul>
        <TrackRow v-for="u in upcoming" :key="`${u.at}-${u.track.id}`" :track="u.track" :active="false" @play="player.jump(u.at)">
          <button class="icon-btn" :aria-label="`Убрать ${u.track.title} из очереди`" @click="player.removeFromQueue(u.at)"><X :size="18" /></button>
        </TrackRow>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.now { position: relative; isolation: isolate; min-height: 94dvh; display: flex; flex-direction: column; padding: calc(10px + var(--safe-top)) 24px 24px; }
.player { animation: rise 0.28s cubic-bezier(0.2, 0.8, 0.2, 1); }
@keyframes rise { from { translate: 0 60px; opacity: 0; } }
header { display: flex; justify-content: space-between; align-items: center; margin: 0 -10px; font-size: 14px; font-weight: 500; }
.art { width: min(100%, 48dvh); margin: auto; border-radius: 24px; box-shadow: 0 28px 70px var(--shade); transition: scale 0.4s cubic-bezier(0.2, 0.8, 0.2, 1); }
.photo { --photo-veil: linear-gradient(color-mix(in srgb, var(--ground) 35%, transparent), color-mix(in srgb, var(--ground) 45%, transparent) 45%, color-mix(in srgb, var(--ground) 84%, transparent) 68%, var(--ground)); }
.resting { scale: 0.9; }
.meta { display: flex; align-items: center; gap: 8px; margin-top: 20px; }
.text { flex: 1; min-width: 0; display: grid; gap: 4px; }
h1 { font-size: 25px; line-height: 1.2; padding-bottom: 3px; }
.artist { font-size: 17px; color: var(--soft); }
.meta [aria-pressed='true'] { color: var(--accent); }
.live { margin: 22px 0; font-weight: 600; color: var(--leaf); }
.seek { margin: 14px 0 6px; }
input { display: block; width: 100%; height: 32px; margin: 0; appearance: none; background: none; cursor: pointer; }
input::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: linear-gradient(to right, var(--accent) var(--done), color-mix(in srgb, var(--text) 24%, transparent) var(--done)); }
input::-webkit-slider-thumb { appearance: none; width: 18px; height: 18px; margin-top: -6px; border-radius: 50%; background: var(--text); }
input::-moz-range-track { height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--text) 24%, transparent); }
input::-moz-range-progress { height: 6px; border-radius: 3px; background: var(--accent); }
input::-moz-range-thumb { width: 18px; height: 18px; border: 0; border-radius: 50%; background: var(--text); }
.times { display: flex; justify-content: space-between; font-size: 13px; color: var(--soft); font-variant-numeric: tabular-nums; }
.source { display: flex; align-items: center; justify-content: center; gap: 12px; margin: 10px 0 6px; font-size: 14px; color: var(--soft); }
.source a { text-decoration: underline; }
.video { flex-wrap: wrap; gap: 4px 18px; }
.kinds { display: flex; justify-content: center; gap: 8px; width: 100%; }
.previews { min-height: 44px; color: var(--soft); text-decoration: underline; }
.full { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; margin: 10px 0 6px; font-size: 14px; color: var(--soft); }
.full span { width: 100%; text-align: center; }
.full .btn { min-height: 44px; padding: 0 16px; background: color-mix(in srgb, var(--text) 16%, transparent); color: var(--text); }
.controls { display: flex; align-items: center; justify-content: space-between; margin: 12px -10px 0; }
.play { width: 82px; height: 82px; border-radius: 50%; display: grid; place-items: center; background: var(--text); color: var(--ground); transition: transform 0.15s; }
.play:active { transform: scale(0.94); }
.mode { color: var(--soft); }
.mode[aria-pressed='true'] { background: var(--accent); color: var(--on-accent); }
.spin { animation: spin 0.9s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
.nothing { margin: auto; }
.queue { padding: 26px var(--pad) calc(26px + var(--safe-bottom)); }
.queue h2 { margin-bottom: 10px; }
/* YouTube's terms: at least 200 px high and nothing drawn over the video. */
.screen { width: calc(100% + 48px); margin: auto -24px; aspect-ratio: 16 / 9; min-height: 200px; flex: none; background: #000; box-shadow: 0 28px 70px var(--shade); }
.screen :deep(iframe) { display: block; width: 100%; height: 100%; border: 0; }
/* On its side the phone shows the video alone. */
@media (orientation: landscape) and (max-height: 520px) {
  .screen { position: fixed; z-index: 10; inset: 0; width: 100vw; height: 100dvh; margin: 0; aspect-ratio: auto; }
}
</style>
