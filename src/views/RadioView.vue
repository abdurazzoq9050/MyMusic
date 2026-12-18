<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { music } from '@/api'
import LoadState from '@/components/LoadState.vue'
import TrackList from '@/components/TrackList.vue'
import { load, save } from '@/stores/storage'
import { useAsync } from '@/useAsync'
defineOptions({ name: 'RadioView' })

const name = ref('')
const country = ref(load('country', ''))
const tag = ref('')
const TAGS = [
  ['', 'Все'], ['pop', 'Поп'], ['rock', 'Рок'], ['dance', 'Танцевальная'], ['jazz', 'Джаз'],
  ['classical', 'Классика'], ['chillout', 'Чилаут'], ['news', 'Новости'],
] as const
const countries = useAsync(() => music.radio.countries()).data
const { data, error, loading, reload } = useAsync(() =>
  music.radio.stations({ name: name.value.trim(), country: country.value, tag: tag.value }),
)
let timer: ReturnType<typeof setTimeout> | undefined
watch([country, tag], () => {
  save('country', country.value)
  data.value = null
  void reload()
})
watch(name, () => {
  clearTimeout(timer)
  timer = setTimeout(reload, 350)
})
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div class="page">
    <h1>Радио</h1>
    <div class="filters">
      <input v-model="name" class="field" type="search" placeholder="Название станции" aria-label="Название станции" />
      <select v-model="country" class="field" aria-label="Страна">
        <option value="">Все страны</option>
        <option v-for="c in countries ?? []" :key="c.code" :value="c.code">{{ c.name }} ({{ c.stations }})</option>
      </select>
    </div>
    <div class="strip tags" role="group" aria-label="Жанр">
      <button v-for="[id, label] in TAGS" :key="id" class="chip" :aria-pressed="tag === id" @click="tag = id">{{ label }}</button>
    </div>
    <LoadState :loading="loading" :error="error" :ready="!!data && !error" @retry="reload">
      <p v-if="!data!.length" class="empty">Станций не нашлось. Выберите другую страну или жанр.</p>
      <TrackList :tracks="data!" />
    </LoadState>
  </div>
</template>

<style scoped>
.filters { display: grid; gap: 10px; margin: 16px 0 12px; }
.tags { gap: 8px; margin-bottom: 14px; }
</style>
