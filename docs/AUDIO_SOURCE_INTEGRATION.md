# Добавление нового источника полного аудио

Эта инструкция описывает текущую архитектуру RazzMuzz и безопасный путь добавления нового источника. Основной Deezer-поиск, очередь, UI и ExoPlayer менять не требуется.

## Как сейчас устроено воспроизведение

```text
src/stores/player.ts
  └─ resolveStream(track)
       ├─ src/audioSource.ts
       │    ├─ Audius: официальный API, совпадение артиста/названия/длительности
       │    └─ Archive.org: поиск свободных релизов
       └─ Android AudioSource Capacitor plugin
            └─ AudioSourceResolver.kt
                 ├─ external_audio.py (Chaquopy + yt-dlp)
                 ├─ LicenseValidator.kt (проверка до получения stream URL)
                 └─ AudioStream { url, headers, duration, ... }
  └─ StreamPlayer.ts
       └─ StreamPlayerPlugin.kt
            └─ StreamPlayer.kt (Media3 ExoPlayer)
```

Поток не сохраняется в постоянный файл: ExoPlayer буферизует данные в памяти. Для остановки/замены трека вызывается `pause()`, а при освобождении экземпляра — `release()`.

## Контракт источника

Источник должен вернуть объект следующей формы (тип уже объявлен в `src/audioSource.ts`):

```ts
export interface AudioStream {
  url: string
  headers: Record<string, string>
  title: string
  artist: string
  duration: number // seconds
  source: string
  page: string
  license: { name: string; url: string } | null
}
```

Требования:
- `url` — HTTPS URL прямого аудиопотока, который источник разрешает воспроизводить таким способом.
- `headers` — только необходимые HTTP-заголовки. Не помещайте сюда секретные ключи.
- `duration` — секунды; если источник не знает длительность, передавайте `0`.
- `page` — каноническая страница записи на сайте источника, не URL временного CDN-потока.
- `title` и `artist` должны быть подтверждены метаданными источника.
- Перед выбором результата проверяйте совпадение трека. Одного совпадения названия недостаточно: учитывайте исполнителя, версию/ремастер и длительность.

## Вариант A — источник с официальным API

Это предпочтительный путь, если сервис предоставляет документированный API и разрешает потоковое воспроизведение.

1. Добавьте API-клиент в `src/api/<source>.ts`.
2. Экспортируйте функцию поиска, возвращающую только записи с прямым разрешённым stream URL.
3. Подключите её в `src/audioSource.ts` отдельной функцией `from<Source>(song)`.
4. Верните `AudioStream` либо `null`.
5. Добавьте функцию в список поиска внутри `find(track)`.
6. Не меняйте `src/stores/player.ts`: он уже выбирает найденный поток и передаёт его в ExoPlayer на Android.

Пример адаптера (псевдокод; замените API-вызовами конкретного сервиса):

```ts
async function fromNewSource(song: Song): Promise<AudioStream | null> {
  const results = await newSource.search(song.artist, song.title)
  const match = results.find((item) =>
    sameArtist(item.artist, song.artist) &&
    plainTitle(item.title) === plainTitle(song.title) &&
    versions(item.title) === versions(song.title) &&
    Math.abs(item.duration - song.duration) <= MAX_GAP &&
    item.streamAllowed === true &&
    item.streamUrl.startsWith('https://'),
  )

  if (!match) return null

  return {
    url: match.streamUrl,
    headers: match.headers ?? {},
    title: match.title,
    artist: match.artist,
    duration: match.duration,
    source: 'NewSource',
    page: match.page,
    license: match.license ?? null,
  }
}
```

Не копируйте этот псевдокод вслепую: поля `streamAllowed`, `streamUrl` и `license` должны соответствовать реальному контракту выбранного API.

## Вариант B — источник, который требует Android/yt-dlp

Используйте этот вариант только для сайтов и записей, для которых условия сервиса и права правообладателя разрешают такой способ потокового воспроизведения.

Текущая Android-цепочка уже готова:

- Python-код: `android/app/src/main/python/external_audio.py`
- Capacitor bridge: `AudioSourcePlugin.kt`
- Resolver: `AudioSourceResolver.kt`
- Проверка прав: `LicenseValidator.kt`

Порядок расширения:

1. **Python extractor.** Добавьте отдельный extractor/адаптер в `external_audio.py`. Не включайте глобально все extractors yt-dlp. Сохраняйте allowlist: регистрируйте только конкретные проверенные классы.
2. **Описание до потока.** Метод `describe()` должен вернуть метаданные и сведения о лицензии, не открывая аудиопоток для воспроизведения.
3. **Проверка на Kotlin.** Добавьте новый идентификатор источника и явное правило в `LicenseValidator.kt`. Не принимайте неизвестную лицензию, пустую лицензию или произвольный флаг от Python как подтверждение прав.
4. **Только после проверки.** `AudioSourceResolver.resolve()` должен вызвать `stream()` только после успешного `LicenseValidator.verify()`.
5. **HTTPS и headers.** Верните прямой HTTPS URL и минимальный набор headers. Не записывайте аудио на диск.
6. **Ошибки и отмена.** Учитывайте `Cancellation`, возвращайте стабильные коды ошибок (`NOT_FOUND`, `NO_AUDIO`, `NETWORK`, `LICENSE_NOT_VERIFIED`, `CANCELLED`).
7. **TypeScript.** Если источник доступен по странице, используйте существующий `native.getStreamUrl({ page })`; если это поиск по треку, добавьте отдельный метод поиска/адаптер и возвращайте общий `AudioStream`.

Важно: наличие extractor в yt-dlp само по себе не означает, что разрешено извлекать и воспроизводить аудио. Не используйте эту схему для обхода ограничений платформы, DRM, авторизации или платной подписки.

## Срок жизни потока и очистка

- CDN URL может истечь. При ошибке воспроизведения используйте уже существующий `refreshStream(track)`: источник должен заново получить URL страницы/записи.
- Не кэшируйте прямой CDN URL дольше короткого периода. Текущий общий cache в `audioSource.ts` живёт 30 минут; для нового источника уменьшите TTL, если его URL живёт меньше.
- При смене трека отменяйте поиск через `cancelResolution()`.
- При переключении с ExoPlayer на локальный файл/HTMLAudio освобождайте ExoPlayer через существующий `release()`.
- Не создавайте временный MP3, если источник отдаёт поток. Если конкретный разрешённый источник требует временного файла, создавайте его в cache directory приложения, удаляйте в `finally`, а также чистите остатки при старте приложения. Не используйте общий Downloads или Music каталог.

## Что проверить перед merge

- [ ] Поиск Deezer не изменился.
- [ ] Совпадение артиста, названия, версии и длительности проверяется.
- [ ] Результат без разрешения на поток не попадает в плеер.
- [ ] URL — HTTPS; headers минимальны и не содержат секретов.
- [ ] Отмена поиска при переключении трека работает.
- [ ] Истёкший URL можно обновить без сброса позиции.
- [ ] Ошибки сети не приводят к зависшему состоянию.
- [ ] При остановке/замене трека ExoPlayer освобождает соединение и буфер.
- [ ] Проверены Android arm64-v8a и x86_64.
- [ ] Выполнены `npm test` и `npm run apk`.

## Файлы, которые обычно нужно менять

| Задача | Файл |
| --- | --- |
| Новый официальный API | `src/api/<source>.ts` |
| Поиск и нормализация результата | `src/audioSource.ts` |
| Extractor/metadata для Android | `android/app/src/main/python/external_audio.py` |
| Разрешённые источники и лицензии | `android/app/src/main/java/com/razzmuzz/app/external/LicenseValidator.kt` |
| Порядок resolve → verify → stream | `AudioSourceResolver.kt` |
| JS ↔ Android bridge | `AudioSourcePlugin.kt` |
| Воспроизведение | `StreamPlayer.kt` — обычно менять не нужно |
| Управление очередью | `src/stores/player.ts` — обычно менять не нужно |

## Почему не нужно менять ExoPlayer

ExoPlayer получает универсальный объект `AudioStream` и воспроизводит `url` с `headers`. Он не должен знать, откуда пришёл трек — из официального API или разрешённого каталога. Вся логика поиска, сопоставления и проверки прав должна оставаться до передачи результата плееру.
