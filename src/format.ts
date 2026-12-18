export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

const rules = new Intl.PluralRules('ru')
const compact = new Intl.NumberFormat('ru', { notation: 'compact' })
/** count(2, 'трек', 'трека', 'треков') gives "2 трека". */
export function count(n: number, one: string, few: string, many: string) {
  const rule = rules.select(n)
  const word = n >= 1000 ? many : rule === 'one' ? one : rule === 'few' ? few : many
  return `${compact.format(n)} ${word}`
}
export const trackCount = (n: number) => count(n, 'трек', 'трека', 'треков')
