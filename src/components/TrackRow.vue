<script setup lang="ts">
import { computed } from 'vue'
import { EllipsisVertical } from '@lucide/vue'
import type { Track } from '@/api'
import { clock } from '@/format'
import { useFiles } from '@/stores/files'
import { usePlayer } from '@/stores/player'
import { useUi } from '@/stores/ui'
import CoverArt from './CoverArt.vue'

const props = defineProps<{ track: Track; active?: boolean; rank?: number }>()
defineEmits<{ play: [] }>()
const player = usePlayer()
const ui = useUi()
const files = useFiles()
/** 0 for a preview without the user's own copy. */
const length = computed(() => (props.track.kind === 'preview' ? files.match(props.track)?.duration ?? 0 : props.track.duration))
const isCurrent = computed(() => props.active ?? player.current?.id === props.track.id)
</script>

<template>
  <li class="row" :class="{ current: isCurrent }">
    <button class="main" :aria-current="isCurrent || undefined" @click="$emit('play')">
      <span v-if="rank" class="rank">{{ rank }}</span>
      <span class="art">
        <CoverArt :art="track.art" />
        <span v-if="isCurrent" class="beat" :class="{ on: player.playing }" aria-hidden="true"><i /><i /><i /></span>
      </span>
      <span class="text">
        <span class="title clip">{{ track.title }}</span>
        <span class="muted clip">{{ track.artist }}</span>
      </span>
      <span v-if="length" class="muted time">{{ clock(length) }}</span>
    </button>
    <button class="icon-btn" :aria-label="`Действия: ${track.title}`" @click="ui.menu = track">
      <EllipsisVertical :size="20" />
    </button>
    <slot />
  </li>
</template>

<style scoped>
.row { display: flex; align-items: center; margin-right: -12px; }
.main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 13px; padding: 7px 0; }
.rank { width: 30px; flex: none; text-align: center; font: 600 16px/1 var(--display); letter-spacing: -0.04em; font-variant-numeric: tabular-nums; color: var(--muted); }
.art { position: relative; width: 54px; flex: none; }
.beat { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; gap: 4px; border-radius: 12px; background: color-mix(in srgb, var(--ground) 66%, transparent); }
.beat i { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); }
.beat.on i { animation: beat 0.5s ease-in-out infinite alternate; }
.beat.on i:nth-child(2) { animation-delay: -0.2s; }
.beat.on i:nth-child(3) { animation-delay: -0.37s; }
@keyframes beat { from { scale: 0.45; } to { scale: 1.15; } }
.text { flex: 1; min-width: 0; display: grid; gap: 1px; }
.title { font-weight: 500; }
.time { font-variant-numeric: tabular-nums; }
.current .title, .current .rank { color: var(--accent); }
.current .title { font-weight: 700; }
</style>
