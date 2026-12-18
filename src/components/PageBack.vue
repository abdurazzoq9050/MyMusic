<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ArrowLeft } from '@lucide/vue'
const router = useRouter()
const back = () => (history.state?.back ? router.back() : router.push('/'))
</script>

<template>
  <button class="icon-btn back" aria-label="Назад" @click="back"><ArrowLeft :size="24" /></button>
</template>

<style scoped>
.back { margin: -12px 0 8px -10px; background: color-mix(in srgb, var(--ground) 60%, transparent); }
</style>
