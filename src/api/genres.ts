/** Audius genre name and its label in the app. */
const LABELS: Record<string, string> = {
  Electronic: 'Электроника', 'Hip-Hop/Rap': 'Хип-хоп и рэп', Pop: 'Поп', Rock: 'Рок',
  'R&B/Soul': 'R&B и соул', House: 'Хаус', Techno: 'Техно', 'Lo-Fi': 'Лоу-фай', Jazz: 'Джаз',
  Classical: 'Классика', Ambient: 'Эмбиент', 'Drum & Bass': 'Драм-н-бейс', Trap: 'Трэп',
  Alternative: 'Альтернатива', Metal: 'Метал', Latin: 'Латино', Reggae: 'Регги', Folk: 'Фолк',
  Funk: 'Фанк', Disco: 'Диско', Dubstep: 'Дабстеп', Trance: 'Транс', Soundtrack: 'Саундтреки',
  World: 'Музыка мира',
}
const slug = (g: string) => g.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-')

/** Deezer's chart number for the genres it has. */
const DEEZER: Record<string, number> = {
  Electronic: 106, 'Hip-Hop/Rap': 116, Pop: 132, Rock: 152, 'R&B/Soul': 165, Jazz: 129,
  Classical: 98, Alternative: 85, Metal: 464, Latin: 197, Reggae: 144, Folk: 466, Funk: 169,
  Soundtrack: 173,
}

export const GENRES = Object.entries(LABELS).map(([name, label]) => ({
  name,
  label,
  slug: slug(name),
  deezer: DEEZER[name] as number | undefined,
}))
