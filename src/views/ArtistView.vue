<script setup lang="ts">
import { useRoute } from 'vue-router'
import { music } from '@/api'
import CoverArt from '@/components/CoverArt.vue'
import LoadState from '@/components/LoadState.vue'
import MediaCard from '@/components/MediaCard.vue'
import PageBack from '@/components/PageBack.vue'
import PlayActions from '@/components/PlayActions.vue'
import TrackList from '@/components/TrackList.vue'
import { count } from '@/format'
import { useLibrary } from '@/stores/library'
import { useAsync } from '@/useAsync'

const id = String(useRoute().params.id)
const library = useLibrary()
const { data, error, loading, reload } = useAsync(async () => {
  const [artist, tracks] = await Promise.all([music.artist(id), music.artistTracks(id)])
  return { artist, tracks }
})
// Extra shelves: if one fails to load, the page simply goes without it.
const extra = useAsync(async () => {
  const [albums, playlists, related] = await Promise.all([
    music.artistAlbums(id).catch(() => []),
    music.artistPlaylists(id).catch(() => []),
    music.relatedArtists(id).catch(() => []),
  ])
  return { shelves: [{ title: 'Альбомы', items: albums }, { title: 'Плейлисты', items: playlists }], related }
}).data
</script>

<template>
  <div class="page">
    <PageBack />
    <LoadState :loading="loading" :error="error" :ready="!!data" @retry="reload">
      <div class="head">
        <CoverArt :art="data!.artist.art" class="art" />
        <div class="name">
          <h1>{{ data!.artist.name }}</h1>
          <p>{{ count(data!.artist.followers, 'подписчик', 'подписчика', 'подписчиков') }}</p>
        </div>
      </div>
      <PlayActions :tracks="data!.tracks" />
      <button class="btn" @click="library.toggleArtist(data!.artist)">
        {{ library.artists.some((a) => a.id === id) ? 'Отписаться' : 'Подписаться' }}
      </button>
      <section class="section">
        <div class="section-head"><h2>Популярные треки</h2></div>
        <p v-if="!data!.tracks.length" class="muted">У артиста нет треков, доступных бесплатно.</p>
        <TrackList :tracks="data!.tracks" />
      </section>
      <template v-if="extra">
        <template v-for="s in extra.shelves" :key="s.title">
          <section v-if="s.items.length" class="section">
            <div class="section-head"><h2>{{ s.title }}</h2></div>
            <div class="strip">
              <MediaCard v-for="c in s.items" :key="c.id" :art="c.art" :title="c.title" :to="`/playlist/${c.id}`" />
            </div>
          </section>
        </template>
        <section v-if="extra.related.length" class="section">
          <div class="section-head"><h2>Похожие артисты</h2></div>
          <div class="strip">
            <MediaCard v-for="a in extra.related" :key="a.id" round :art="a.art" :title="a.name" :to="`/artist/${a.id}`" />
          </div>
        </section>
      </template>
      <section v-if="data!.artist.bio" class="section">
        <div class="section-head"><h2>Об артисте</h2></div>
        <p class="bio">{{ data!.artist.bio }}</p>
      </section>
    </LoadState>
  </div>
</template>

<style scoped>
.head { position: relative; margin: calc(-84px - var(--safe-top)) calc(-1 * var(--pad)) 0; z-index: -1; }
.art { width: 100%; border-radius: 0; mask: linear-gradient(#000 45%, transparent); }
.name { margin-top: -88px; padding: 0 var(--pad); position: relative; }
h1 { font-size: 40px; font-weight: 800; line-height: 1.02; letter-spacing: -0.05em; text-shadow: 0 2px 24px color-mix(in srgb, var(--ground) 70%, transparent); }
.name p { margin-top: 10px; color: var(--soft); }
.bio { white-space: pre-line; overflow-wrap: anywhere; }
</style>
