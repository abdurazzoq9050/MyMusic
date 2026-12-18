<script setup lang="ts">
defineProps<{ loading: boolean; error: string; ready: boolean }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <slot v-if="ready" />
  <div v-else-if="error" class="empty" role="alert">
    <p>{{ error }}</p>
    <button class="btn" @click="$emit('retry')">Попробовать ещё раз</button>
  </div>
  <div v-else-if="loading" class="bones" role="status" aria-label="Загрузка">
    <i v-for="n in 5" :key="n" />
  </div>
</template>

<style scoped>
.bones { display: grid; gap: 14px; padding: 8px 0; }
i { height: 54px; border-radius: 12px; background: var(--surface); animation: pulse 1.2s ease-in-out infinite alternate; }
@keyframes pulse { to { opacity: 0.45; } }
</style>
