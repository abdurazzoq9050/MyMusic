import { describe, expect, it } from 'vitest'
import { hslHex, mainColor } from './photo'

const fill = (...parts: [number, number, number, number][]) =>
  parts.flatMap(([count, r, g, b]) => Array.from({ length: count }, () => [r, g, b, 255]).flat())

describe('mainColor', () => {
  it('prefers a vivid colour over a larger grey area', () => {
    const { h } = mainColor(fill([900, 120, 120, 120], [100, 20, 80, 230]))
    expect(h).toBeGreaterThan(210)
    expect(h).toBeLessThan(230)
  })
  it('averages reds on both sides of hue zero', () => {
    const { h } = mainColor(fill([100, 230, 20, 25]))
    expect(Math.min(h, 360 - h)).toBeLessThan(5)
  })
  it('reports no saturation for a black and white picture', () => {
    expect(mainColor(fill([500, 0, 0, 0], [500, 255, 255, 255]))).toEqual({ h: 0, s: 0 })
  })
})

it('hslHex converts and wraps hues', () => {
  expect(hslHex(0, 100, 50)).toBe('#ff0000')
  expect(hslHex(-120, 100, 50)).toBe('#0000ff')
})
