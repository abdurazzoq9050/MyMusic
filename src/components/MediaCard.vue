<script setup lang="ts">
import CoverArt from './CoverArt.vue'
defineProps<{ art: string[]; title: string; subtitle?: string; to?: string; round?: boolean }>()
</script>

<template>
  <component :is="to ? 'RouterLink' : 'button'" :to="to" class="card">
    <CoverArt :art="art" :round="round" />
    <span class="title clip">{{ title }}</span>
    <span v-if="subtitle" class="muted clip">{{ subtitle }}</span>
  </component>
</template>

<style scoped>
.card { display: grid; grid-template-columns: minmax(0, 1fr); width: 158px; transition: transform 0.15s; }
.card:active { transform: scale(0.97); }
.card > :first-child:not(.round) { border-radius: 18px; }
.title { margin-top: 10px; font-weight: 600; font-size: 15px; }
.round ~ .title { text-align: center; }
</style>
