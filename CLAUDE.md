# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

razzmuzz is a music and radio app for Android: a Vue 3 + Pinia single-page app wrapped by Capacitor. It has no backend. The phone calls public APIs directly (only Epidemic Sound needs a key, entered by the user), and all user data stays on the device. UI text and README are in Russian; code comments are in English.

## Commands

- `npm run dev`: dev server on port 5173. Vite refuses to start a second instance for this project, so reuse one that is already running.
- `npm test`: all tests (Vitest, no DOM environment, so only pure functions are tested)
- `npx vitest run src/stores/queue.test.ts -t "part of a test name"`: one file, or one test
- `npx vue-tsc --noEmit`: type-check only
- `npm run build`: type-check, then build to `dist/`
- `npm run apk`: build, sync Capacitor and assemble `android/app/build/outputs/apk/debug/app-debug.apk`. Needs Android SDK 36 and `JAVA_HOME` pointing at JDK 21 (Android Studio's `jbr` folder works). The `razzmuzz.apk` in the root is a manual copy that this does not update.

There is no linter.

## Architecture

### Music sources (`src/api`)

Screens and stores use only the `music` object from `src/api/index.ts`, never a source module. Each source maps its raw responses to the shared types in `types.ts`:

- **Deezer**: the large catalogue, 30-second previews only. IDs carry a `dz-` prefix, and `index.ts` uses it to route artist and album calls to the source that issued the ID. Deezer sends no CORS headers, so requests use JSONP in a browser and `CapacitorHttp` on the phone.
- **YouTube** (`youtubeMusic.ts`): with a Google sign-in or key it leads `searchAll` and `hits`, and Deezer stands in when it fails. Songs are videos (`yt-`, kind `video`), artists are channels (`ytc-`), albums are playlists (`ytp-`). A search costs 100 of 10,000 daily units and other calls 1, so prefer the latter and keep search results (`kept`).
- **Audius**: full tracks by independent artists. It supplies the "wave" (endless mix).
- **Radio Browser**: live stations.
- **Epidemic Sound** (`music.epidemic`): full tracks and collections with the user's own key, entered in `SettingsView` and kept in `localStorage`. IDs carry an `es-` prefix. Each stream address costs credits on the Free plan, so `audioSource.ts` reuses it until it expires. Their terms allow caching for an hour at most, so never give these results a `useAsync` cache key.

`Track.kind` (`track`, `preview`, `station`, `file`, `external`, `video`) drives behaviour across the app. Previews have an empty `streamUrl` because Deezer's links expire: the player fetches a fresh one on each start. Stations have duration 0 and cannot be seeked.

### Full versions

- `stores/files.ts` holds the user's own audio. `player.start()` plays a matching file instead of a Deezer preview, and `files.match()` tells the UI so.
- `useFullVersion.ts` opens a track's page in YouTube, or its clip in `ClipView`.
- `api/youtube.ts` only finds a link to open in YouTube; it never supplies audio. It needs the user's Google sign-in or `VITE_YOUTUBE_KEY` in `.env.local`, and otherwise returns the search page.
  One search finds both the track's video and its music video (`clips`). The daily quota is about a hundred searches, so results are remembered and lists are never looked up ahead. With `player.whole` on (the default), `start()` plays a preview's whole song through `videoPlayer.ts`, in sight on `PlayerView` in place of the cover; it pauses when that screen closes. `setClip` switches it between the plain recording and the music video. `ClipView` plays a music video in YouTube's embedded player (`youtubePlayer.ts`): its terms forbid extracting the stream, covering the player or playing in the background.
- The sign-in is made in `SettingsView`. For Google, `GoogleAuthPlugin.kt` asks Play services, which recognise the app by package and signing key and renew the token themselves.
- `match.ts` decides whether two titles are the same recording, keeping remixes and live takes apart.

### Playback (`src/stores/player.ts`)

One store owns the queue, shuffle, repeat and wave, and one `Audio` element plays everything but full-length streams. `start()` is the only place that resolves a track to an audio URL. Anything asynchronous there must re-check `current.value` afterwards, since the user may have moved on; wave requests use the `session` counter for the same reason. `queue`, `current` and `wave` are shallow refs: replace arrays instead of mutating them. Pure queue logic is in `queue.ts`, mood pools and track selection in `wave.ts`.

### Android bridge

`src/native.ts` watches the player store and reports state to the custom `NowPlaying` plugin. `NowPlayingPlugin.java` passes it to `PlaybackService.java`, a foreground service that keeps playback alive with the screen off and shows the media notification. Lock screen buttons come back as `action` events. In a browser, `navigator.mediaSession` in the player store does this job.

### Full-length streams

`src/audioSource.ts` looks for audio that may be streamed in place of a Deezer preview, or for a page the user links to (kind `external`, `link-` ID). Nothing is downloaded. `player.start()` tries the user's own file, then this, then the preview.

- A matching name is not permission. Audius counts only when the uploading account is verified and is the artist. archive.org and Wikimedia Commons pages (phone only) go through `LicenseValidator.kt`, which refuses whatever it cannot confirm; `SourceUrl.kt` and the extractors registered in `external_audio.py` limit the sites. Keep it that way when adding sources.
- `AudioSourcePlugin.kt` runs yt-dlp on Chaquopy's Python, only to find the stream address and headers.
- `StreamPlayer.kt` plays these streams with ExoPlayer, buffering in memory. `src/streamPlayer.ts` gives it the shape of an audio element, so the player store switches between the two. All other audio still uses the element.
- When a stream fails, `renew()` in the player store looks its address up again and continues from the same place, then falls back to the preview.
- The APK is 64-bit only, and the build computer needs Python 3.13. `gradlew :app:testDebugUnitTest` in `android/` runs the Kotlin tests, with the real ExoPlayer on Robolectric.

### Storage

- `stores/storage.ts`: JSON in `localStorage` under the `razzmuzz:` prefix. `save` swallows quota errors, so keep large data out of it.
- IndexedDB (`stores/idb.ts`, one key-value store): the background picture (`photo`) and the user's music (`audio:<id>`, `meta:<id>`). File covers appear in `Track.art` as `cover:<id>`, which `CoverArt` resolves.

### Data loading

Views load through `useAsync`, which drops outdated responses and can show cached data under a key, and render through `LoadState` (loading, error with retry, ready). The four tab views are kept alive by component name, so each needs `defineOptions({ name })` matching `TABS` in `App.vue`.

### Themes

Adding a theme touches three files:

- `src/themes.css`: colour tokens in a `[data-theme='id']` block. Components use only these tokens, and nesting the attribute previews a theme in place (as the picker does).
- `src/stores/theme.ts`: the `THEMES` entry. `ground` must equal `--ground`, and `tones` must follow the order of `MOODS` in `wave.ts`.
- `src/components/figures.ts`: the shape the beads form in `WaveHero`'s canvas.

The `photo` theme is different: its palette comes from the hue found in the user's picture (`--photo-h`, `--photo-s`).

### Navigation

The router uses hash URLs so the build runs from an APK or any static host. Bottom sheets (`TrackSheet`, `ThemeSheet`) are opened through the `ui` store, and a router guard makes the phone's Back button close an open sheet first. Register any new sheet in that guard.
