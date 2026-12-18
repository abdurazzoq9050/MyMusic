import { idb } from './idb'

/** The user's own background picture. It stays in this device's IndexedDB and is never uploaded. */

/** Hue 0-360 and saturation 0-100 of the picture's most noticeable colour. */
export interface PhotoColor { h: number; s: number }

/** Finds the strongest hue in RGBA pixels: vivid mid-tones count most, greys hardly at all. */
export function mainColor(pixels: ArrayLike<number>): PhotoColor {
  const bins = Array.from({ length: 24 }, () => ({ weight: 0, x: 0, y: 0, s: 0 }))
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i]! / 255, pixels[i + 1]! / 255, pixels[i + 2]! / 255]
    const max = Math.max(r, g, b)
    const chroma = max - Math.min(r, g, b)
    if (chroma < 0.08) continue
    const sector = max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
    const h = sector * 60
    const bin = bins[Math.floor(h / 15) % 24]!
    const weight = chroma * chroma
    bin.weight += weight
    bin.x += Math.cos((h * Math.PI) / 180) * weight
    bin.y += Math.sin((h * Math.PI) / 180) * weight
    bin.s += (chroma / max) * weight
  }
  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a))
  // Under this, the picture is black and white for all practical purposes.
  if (best.weight < (pixels.length / 4) * 0.0005) return { h: 0, s: 0 }
  const h = (Math.atan2(best.y, best.x) * 180) / Math.PI
  return { h: Math.round(h + 360) % 360, s: Math.round(Math.max(45, (best.s / best.weight) * 100)) }
}

export function hslHex(h: number, s: number, l: number) {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const channel = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12
    return Math.round((l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

const MAX_SIDE = 1600
/** Shrinks the picture to screen size and reads its colour. Throws if the file is not a readable image. */
export async function preparePhoto(file: Blob): Promise<{ blob: Blob; color: PhotoColor }> {
  const image = await createImageBitmap(file)
  const draw = (scale: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    return { canvas, ctx }
  }
  const longest = Math.max(image.width, image.height)
  const small = draw(Math.min(1, 64 / longest))
  const color = mainColor(small.ctx.getImageData(0, 0, small.canvas.width, small.canvas.height).data)
  const full = draw(Math.min(1, MAX_SIDE / longest)).canvas
  image.close()
  const blob = await new Promise<Blob | null>((done) => full.toBlob(done, 'image/jpeg', 0.86))
  if (!blob) throw new Error('encode')
  return { blob, color }
}

export const readPhoto = () => idb<Blob | undefined>('readonly', (s) => s.get('photo'))
export const writePhoto = (blob: Blob) => idb('readwrite', (s) => s.put(blob, 'photo'))
export const erasePhoto = () => idb('readwrite', (s) => s.delete('photo'))
