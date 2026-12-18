import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import { erasePhoto, hslHex, preparePhoto, readPhoto, writePhoto, type PhotoColor } from './photo'
import { load, save } from './storage'

/** Main, light and dark shade. */
export type Tone = [string, string, string]
/** What the beads on the home screen form. */
export type Figure = 'lime' | 'record' | 'planet' | 'sea' | 'flask' | 'berry' | 'ripple'
export interface Theme {
  id: string
  label: string
  light?: boolean
  /** Browser and status bar colour; equals --ground in themes.css. */
  ground: string
  figure: Figure
  /** One per mood, in the order of MOODS. Genre tiles reuse them. */
  tones: Tone[]
}

export const THEMES: Theme[] = [
  {
    id: 'lime', label: 'Чёрный лайм', ground: '#000000', figure: 'lime',
    tones: [
      ['#9be000', '#e6ff8f', '#2f4a00'], ['#e0e000', '#fdffa3', '#4d4a00'], ['#1fbf75', '#a4f7cd', '#064a2b'],
      ['#ffd400', '#fff3a0', '#574400'], ['#6fd13c', '#d3ffb5', '#1f4d0c'], ['#2aa79a', '#a6f0e6', '#0a433d'],
      ['#7d8f5a', '#c6ff1a', '#272e1a'],
    ],
  },
  {
    id: 'mono', label: 'Моно', ground: '#000000', figure: 'record',
    tones: [
      ['#8c8c8c', '#ffffff', '#242424'], ['#b5b5b5', '#ffffff', '#3d3d3d'], ['#6e6e6e', '#dcdcdc', '#1c1c1c'],
      ['#c4c4c4', '#ffffff', '#474747'], ['#9a9a9a', '#f2f2f2', '#2e2e2e'], ['#5c5c5c', '#c2c2c2', '#1f1f1f'],
      ['#4a4a4a', '#ffffff', '#141414'],
    ],
  },
  {
    id: 'space', label: 'Космос', ground: '#060920', figure: 'planet',
    tones: [
      ['#7a5cff', '#ffc98a', '#241266'], ['#f0642f', '#ffd89c', '#5c1a12'], ['#1e94c9', '#a9f1ff', '#0a3560'],
      ['#e09a2b', '#fff0b8', '#573408'], ['#d146b4', '#ffc4ee', '#521050'], ['#4468e0', '#bccdff', '#152463'],
      ['#b02a4c', '#ff9aa4', '#3d0a26'],
    ],
  },
  {
    id: 'sea', label: 'Бело-синий', light: true, ground: '#ffffff', figure: 'sea',
    tones: [
      ['#1453ff', '#8ab4ff', '#0a2a9c'], ['#0077ff', '#7cc8ff', '#003f94'], ['#0a93b8', '#8adcf0', '#045066'],
      ['#2f7dff', '#a8d0ff', '#1546a8'], ['#5b4dff', '#b7b0ff', '#2c2199'], ['#3c64a8', '#a5bee6', '#1b3566'],
      ['#0b2a7a', '#5f8cff', '#050f38'],
    ],
  },
  {
    id: 'lab', label: 'Лаборатория', ground: '#04201f', figure: 'flask',
    tones: [
      ['#ff5a3c', '#ffd9a0', '#6b1d24'], ['#f08a00', '#ffe9a0', '#633000'], ['#1ba79b', '#b8f5e6', '#07504b'],
      ['#e8b400', '#fff2b0', '#5e4500'], ['#e0457f', '#ffc2d4', '#631338'], ['#4b7fd1', '#c3dbff', '#173663'],
      ['#b3322a', '#ffab7a', '#420f12'],
    ],
  },
  {
    id: 'razz', label: 'Малина', ground: '#250619', figure: 'berry',
    tones: [
      ['#d81e63', '#ff8fb6', '#8f0b42'], ['#c23a00', '#ffb26b', '#7d1d00'], ['#0b7285', '#8be0e6', '#064653'],
      ['#95600a', '#ffdb70', '#5c3800'], ['#8a2be2', '#dcb3ff', '#4d0f8a'], ['#3552b5', '#a9bdff', '#1b2c70'],
      ['#7d3550', '#e0567f', '#45142a'],
    ],
  },
]

export const PHOTO = 'photo'
/** Moods keep the picture's palette and step around its hue. */
function photoTheme({ h, s }: PhotoColor): Theme {
  const tone = (shift: number): Tone => [hslHex(h + shift, s, 58), hslHex(h + shift, s, 86), hslHex(h + shift, s * 0.8, 20)]
  return {
    id: PHOTO, label: 'Своё фото', ground: hslHex(h, s * 0.45, 6), figure: 'ripple',
    tones: [0, 25, -30, 50, -55, 180, 12].map(tone),
  }
}

export const useTheme = defineStore('theme', () => {
  const id = ref(load('theme', THEMES[0]!.id))
  const color = ref(load<PhotoColor | null>('photo-color', null))
  /** Object URL of the user's picture, once it has been read. */
  const photo = ref('')
  const current = computed(() =>
    id.value === PHOTO && color.value
      ? photoTheme(color.value)
      : THEMES.find((t) => t.id === id.value) ?? THEMES[0]!,
  )
  const tone = (i: number) => current.value.tones[i % current.value.tones.length]!

  watch(current, (theme) => {
    save('theme', theme.id)
    document.documentElement.dataset.theme = theme.id
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.ground)
    // The names describe the background: Dark means light icons. Does nothing in a browser.
    void SystemBars.setStyle({ style: theme.light ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {})
  }, { immediate: true })

  watch(color, (c) => {
    save('photo-color', c)
    const style = document.documentElement.style
    style.setProperty('--photo-h', String(c?.h ?? 0))
    style.setProperty('--photo-s', `${c?.s ?? 0}%`)
  }, { immediate: true })

  function show(blob: Blob | null) {
    if (photo.value) URL.revokeObjectURL(photo.value)
    photo.value = blob ? URL.createObjectURL(blob) : ''
  }
  function forget() {
    show(null)
    color.value = null
    if (id.value === PHOTO) id.value = THEMES[0]!.id
  }
  if (color.value) {
    // The system may clear storage behind the app's back; then return to a built-in theme.
    void readPhoto().catch(() => undefined).then((blob) => {
      if (photo.value) return
      if (blob) show(blob)
      else forget()
    })
  }

  /** Throws when the file cannot be read as an image or saved. */
  async function setPhoto(file: Blob) {
    const ready = await preparePhoto(file)
    await writePhoto(ready.blob)
    show(ready.blob)
    color.value = ready.color
    id.value = PHOTO
  }
  async function removePhoto() {
    await erasePhoto()
    forget()
  }

  return { id, current, tone, photo, setPhoto, removePhoto }
})
