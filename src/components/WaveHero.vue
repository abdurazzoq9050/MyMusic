<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
import { LoaderCircle, Palette, Pause, Play } from '@lucide/vue'
import { usePlayer } from '@/stores/player'
import { useTheme } from '@/stores/theme'
import { useUi } from '@/stores/ui'
import { MOODS } from '@/stores/wave'
import { FIGURES } from './figures'
import PhotoBackdrop from './PhotoBackdrop.vue'

const player = usePlayer()
const theme = useTheme()
const ui = useUi()
const canvas = ref<HTMLCanvasElement>()
const picked = ref(player.wave ?? MOODS[0]!)
const isWave = computed(() => player.wave?.id === picked.value.id)
const moving = computed(() => isWave.value && player.playing)

function press() {
  ripple()
  if (isWave.value) player.toggle()
  else void player.playWave(picked.value)
}
function pick(mood: (typeof MOODS)[number]) {
  picked.value = mood
  ripple()
  void player.playWave(mood)
}

const tone = computed(() => theme.tone(MOODS.findIndex((m) => m.id === picked.value.id)))

const still = matchMedia('(prefers-reduced-motion: reduce)').matches
let frame = 0
let phase = 0
let swell = 0.25
let last = 0
/** Seconds since the last press; its ring runs outward through the beads. */
let ring = 9

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** Dark to light in 32 steps, so a frame never has to build colours. */
const palette = computed(() => {
  const [main, light, dark] = tone.value.map(rgb) as [number[], number[], number[]]
  return Array.from({ length: 32 }, (_, i) => {
    const t = (i / 31) * 2
    const [from, to, k] = t < 1 ? [dark, main, t] : [main, light, t - 1]
    return `rgb(${from.map((c, n) => Math.round(c + (to[n]! - c) * k)).join(' ')})`
  })
})

/** The theme's figure as a speaker: packed beads that swell as sound moves out from the button. */
function draw(now: number) {
  frame = 0
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  const dpr = Math.min(devicePixelRatio, 2)
  const w = el.clientWidth
  const h = el.clientHeight
  if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
    el.width = Math.round(w * dpr)
    el.height = Math.round(h * dpr)
  }
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  const target = moving.value ? 1 : 0.25
  swell += (target - swell) * Math.min(1, dt * 2.5)
  phase += dt * 5 * swell
  ring += dt

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  const cx = w / 2
  const cy = h / 2
  const { gap: GAP, bead } = FIGURES[theme.current.figure]
  const size = Math.min(w * 0.47, h * 0.46)
  const rowGap = GAP * 0.866
  const rows = Math.ceil(cy / rowGap)
  const cols = Math.ceil(cx / GAP) + 1
  for (let row = -rows; row <= rows; row++) {
    for (let col = -cols; col <= cols; col++) {
      const dx = (col + (row % 2 ? 0.5 : 0)) * GAP
      const dy = row * rowGap
      const d = Math.hypot(dx, dy)
      const { body, tone: tint } = bead(dx, dy, d, size, phase * 0.5)
      const wave = Math.sin(d * 0.042 - phase) * 0.6 + Math.sin(dx * 0.021 + dy * 0.013 + phase * 0.6) * 0.4
      const pulse = Math.exp(-(((d - ring * 520) / 38) ** 2))
      const lift = 0.5 + wave * 0.5 * (0.45 + swell * 0.55) + pulse * 0.5
      const r = Math.max(0, GAP * (0.07 + body * (0.31 + lift * 0.15)) + pulse * 2)
      const shade = body * (0.25 + lift * 0.62 + tint) + (1 - body) * (0.3 + pulse * 0.5 + tint * 0.4)
      ctx.fillStyle = palette.value[Math.max(0, Math.min(31, Math.round(shade * 31)))]!
      ctx.beginPath()
      ctx.arc(cx + dx, cy + dy, r, 0, 7)
      ctx.fill()
      if (body > 0.5 && GAP > 15) {
        ctx.fillStyle = `rgb(255 255 255 / ${0.1 + lift * 0.3})`
        ctx.beginPath()
        ctx.arc(cx + dx - r * 0.34, cy + dy - r * 0.38, r * 0.19, 0, 7)
        ctx.fill()
      }
    }
  }
  // Keep animating while music plays and until the beads settle.
  if (!still && (moving.value || swell > 0.26 || ring < 1.2)) frame = requestAnimationFrame(draw)
}
function wake() {
  if (frame) return
  last = performance.now()
  frame = requestAnimationFrame(draw)
}
function ripple() {
  ring = 0
  wake()
}
function sleep() {
  cancelAnimationFrame(frame)
  frame = 0
}
watch([moving, tone], wake)
onMounted(() => {
  wake()
  addEventListener('resize', wake)
})
onActivated(wake)
onDeactivated(sleep)
onBeforeUnmount(() => {
  sleep()
  removeEventListener('resize', wake)
})
</script>

<template>
  <section class="wave" :style="{ '--tint': tone[2] }">
    <PhotoBackdrop v-if="theme.current.id === 'photo'" class="photo" />
    <button class="icon-btn themes" aria-label="Выбрать тему" @click="ui.themes = true"><Palette :size="23" /></button>
    <div class="figure">
      <canvas ref="canvas" aria-hidden="true" />
      <button class="play" :aria-label="moving ? 'Пауза' : 'Включить волну'" @click="press">
        <LoaderCircle v-if="player.waveLoading" class="spin" :size="36" />
        <Pause v-else-if="moving" :size="36" fill="currentColor" />
        <Play v-else :size="36" fill="currentColor" class="nudge" />
      </button>
    </div>
    <h1>Моя волна</h1>
    <p class="clip">
      {{ isWave && player.current
        ? `${player.current.artist}: ${player.current.title}`
        : 'Бесконечный поток полных треков' }}
    </p>
    <div class="strip moods" role="group" aria-label="Настроение">
      <button
        v-for="m in MOODS" :key="m.id" class="chip"
        :aria-pressed="m.id === picked.id" @click="pick(m)"
      >{{ m.label }}</button>
    </div>
  </section>
</template>

<style scoped>
@property --tint { syntax: '<color>'; inherits: true; initial-value: #2f4a00; }
.wave {
  position: relative; isolation: isolate;
  margin: calc(-26px - var(--safe-top)) calc(-1 * var(--pad)) 0;
  padding: var(--safe-top) var(--pad) 0;
  background: linear-gradient(color-mix(in srgb, var(--tint) var(--tint-mix), var(--ground)), var(--ground) 78%);
  transition: --tint 0.6s;
}
.themes { position: absolute; z-index: 1; top: calc(8px + var(--safe-top)); right: 8px; background: color-mix(in srgb, var(--ground) 55%, transparent); }
.photo { bottom: auto; height: calc(100% - 40px); --photo-veil: linear-gradient(color-mix(in srgb, var(--ground) 18%, transparent) 45%, color-mix(in srgb, var(--ground) 78%, transparent) 72%, var(--ground)); }
.figure { position: relative; height: clamp(300px, 50dvh, 440px); margin: 0 calc(-1 * var(--pad)); display: grid; place-items: center; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; mask: linear-gradient(#000 82%, transparent); }
h1 { font-size: clamp(38px, 11.6vw, 56px); font-weight: 800; line-height: 1; letter-spacing: -0.055em; white-space: nowrap; }
@media (min-width: 520px) { h1 { font-size: 58px; } }
p { margin: 12px 0 20px; color: var(--soft); }
.play {
  position: relative; width: 96px; height: 96px; border-radius: 50%;
  display: grid; place-items: center; background: var(--text); color: var(--ground);
  box-shadow: 0 8px 34px var(--shade); transition: transform 0.15s;
}
.play:active { transform: scale(0.92); }
.nudge { translate: 3px 0; }
.spin { animation: spin 0.9s linear infinite; }
@keyframes spin { to { rotate: 360deg; } }
.moods { gap: 8px; }
</style>
