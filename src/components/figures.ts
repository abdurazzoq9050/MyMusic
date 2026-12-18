import type { Figure } from '@/stores/theme'

export interface Bead {
  /** 0 is a tiny grille hole, 1 a full bead; negative hides it. */
  body: number
  /** Added to the bead's shade; negative is darker. */
  tone: number
}
interface Shape {
  /** Distance between beads. */
  gap: number
  /** x and y from the centre, d the distance, size the figure's radius, t a slow clock that runs with the music. */
  bead(x: number, y: number, d: number, size: number, t: number): Bead
}
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const SEGMENT = (Math.PI * 2) / 9

export const FIGURES: Record<Figure, Shape> = {
  /** A raspberry that narrows towards its tip. */
  berry: {
    gap: 25,
    bead(x, y, _d, size) {
      const v = y / size
      const edge = Math.hypot(x / (size * (v > 0 ? 1 - v * v * 0.28 : 1)), v)
      return { body: clamp((1.08 - edge) * 5), tone: -v * 0.14 }
    },
  },
  /** A slice of lime: rind, pale pith, nine segments. Turns slowly. */
  lime: {
    gap: 14,
    bead(x, y, d, size, t) {
      const e = d / size
      if (e > 1.04) return { body: 0, tone: 0 }
      if (e > 0.9) return { body: 1, tone: -0.12 }
      if (e > 0.82) return { body: 0.12, tone: 0.5 }
      const turn = Math.atan2(y, x) + t * 0.12
      const off = turn - Math.round(turn / SEGMENT) * SEGMENT
      const toCut = Math.abs(d * Math.sin(off))
      return toCut < 6 ? { body: 0.12, tone: 0.5 } : { body: 1, tone: 0.08 + (1 - e) * 0.15 }
    },
  },
  /** A vinyl record: grooves, a label and two turning glints. */
  record: {
    gap: 13,
    bead(x, y, d, size, t) {
      const e = d / size
      if (e > 1.03) return { body: 0, tone: 0 }
      if (e < 0.4) return { body: 1, tone: 0.45 }
      const groove = 0.5 + 0.5 * Math.cos(e * 46)
      const glint = Math.abs(Math.cos(Math.atan2(y, x) - 0.8 - t * 0.35)) ** 10
      return { body: 0.3 + groove * 0.6, tone: glint * 0.75 - 0.3 }
    },
  },
  /** A lit planet among stars, with a tilted ring that passes in front of it. */
  planet: {
    gap: 13,
    bead(x, y, d, size) {
      const radius = size * 0.6
      const u = x * 0.94 - y * 0.34
      const v = x * 0.34 + y * 0.94
      const ring = Math.hypot(u, v / 0.3) / size
      if (ring > 0.8 && ring < 1.06 && (v > 0 || d > radius)) return { body: 0.72, tone: 0.5 }
      if (d > radius) {
        // Scattered stars; the rest of the sky stays empty.
        const noise = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1
        return noise > 0.91 ? { body: (noise - 0.91) * 3.4, tone: 1.4 } : { body: -0.22, tone: 0 }
      }
      const light = -(x + y) / (radius * 1.9)
      return { body: 1, tone: light * 0.42 + Math.sin(v * 0.11) * 0.08 - 0.08 }
    },
  },
  /** A bubbling flask: glass outline, sloshing liquid, bubbles escaping from the neck. */
  flask: {
    gap: 13,
    bead(x, y, _d, size, t) {
      const s = size * 0.84
      const v = y / s
      const u = Math.abs(x) / s
      const wall = 13 / s
      const half = v < -0.4 ? 0.24 : 0.24 + (v + 0.4) * 0.56
      if (v > -0.92 && v < 0.9 && u < half) {
        if (u > half - wall * 1.15 || v > 0.9 - wall) return { body: 0.75, tone: 0.5 }
        const level = -0.2 + Math.sin(x * 0.04 + t * 1.6) * 0.04
        if (v < level) return { body: -0.22, tone: 0 }
        const fizz = Math.sin(x * 0.13) * Math.sin(y * 0.09 + t * 2 + x * 0.3)
        return fizz > 0.72 ? { body: 0.3, tone: 0.55 } : { body: 1, tone: 0.12 - v * 0.3 }
      }
      if (v >= -1.02 && v <= -0.92 && u < 0.34) return { body: 0.75, tone: 0.5 }
      // Three bubbles drift up, growing until they leave the screen.
      for (let i = 0; i < 3; i++) {
        const rise = (t * 0.09 + i / 3 + 0.1) % 1
        const bx = Math.sin(i * 2.4 + rise * 4) * 0.3 * s * (0.4 + rise)
        const by = -s * (1.02 + rise * 0.5)
        if (v < -1.02 && Math.hypot(x - bx, y - by) < 10 + rise * 12) return { body: 0.9, tone: 0.2 }
      }
      return { body: -0.22, tone: 0 }
    },
  },
  /** Rings running outward over the user's picture, which shows between them. */
  ripple: {
    gap: 15,
    bead(_x, _y, d, size, t) {
      const crest = Math.sin(d * 0.062 - t * 2)
      const fade = clamp(1.25 - d / size)
      return crest > 0.35 && fade > 0 ? { body: (crest - 0.35) * 0.9 * fade, tone: 0.5 } : { body: -0.24, tone: 0 }
    },
  },
  /** Open water under a swell. */
  sea: {
    gap: 16,
    bead(x, y, _d, size, t) {
      const surface = -size * 0.42 + Math.sin(x * 0.019 + t) * 24 + Math.sin(x * 0.037 - t * 0.7) * 10
      const depth = (y - surface) / size
      return { body: clamp(0.5 + depth * 6), tone: 0.32 - depth * 0.42 }
    },
  },
}
