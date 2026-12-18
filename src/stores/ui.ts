import { defineStore } from 'pinia'
import { ref, shallowRef } from 'vue'
import type { Track } from '@/api'

export const useUi = defineStore('ui', () => {
  /** The track whose action sheet is open. */
  const menu = shallowRef<Track | null>(null)
  const themes = ref(false)
  /** The sheet that imports music by link. */
  const importing = ref(false)
  return { menu, themes, importing }
})
