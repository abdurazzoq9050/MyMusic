export type Repeat = 'off' | 'all' | 'one'

export function shuffled<T>(list: readonly T[], random = Math.random): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** The current item first, everything else shuffled after it. */
export function shuffleAround<T>(list: readonly T[], index: number, random = Math.random): T[] {
  return [list[index]!, ...shuffled(list.filter((_, i) => i !== index), random)]
}

/** Index to play next, or -1 when the queue is finished. */
export function nextIndex(length: number, index: number, repeat: Repeat, ended: boolean): number {
  if (!length) return -1
  if (ended && repeat === 'one') return index
  if (index + 1 < length) return index + 1
  return repeat === 'off' ? -1 : 0
}

export function removeAt<T>(list: readonly T[], index: number, at: number) {
  return { list: list.filter((_, i) => i !== at), index: at < index ? index - 1 : index }
}
