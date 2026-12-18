import { createRouter, createWebHashHistory } from 'vue-router'
import HomeView from './views/HomeView.vue'
import { useUi } from './stores/ui'

// Hash URLs need no server rules, so the app opens from any static host or an APK.
export const router = createRouter({
  history: createWebHashHistory(),
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
  routes: [
    { path: '/', component: HomeView },
    { path: '/search', component: () => import('./views/SearchView.vue') },
    { path: '/radio', component: () => import('./views/RadioView.vue') },
    { path: '/library', component: () => import('./views/LibraryView.vue') },
    { path: '/chart/:slug?', component: () => import('./views/ChartView.vue') },
    { path: '/artist/:id', component: () => import('./views/ArtistView.vue') },
    { path: '/playlist/:id', component: () => import('./views/CollectionView.vue') },
    { path: '/settings', component: () => import('./views/SettingsView.vue') },
    { path: '/my/:id', component: () => import('./views/MyPlaylistView.vue') },
    { path: '/player', component: () => import('./views/PlayerView.vue'), meta: { full: true } },
    { path: '/clip/:id', component: () => import('./views/ClipView.vue'), meta: { full: true } },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
})

// The phone's Back button closes an open sheet before it leaves the page.
router.beforeEach(() => {
  const ui = useUi()
  if (!ui.menu && !ui.themes && !ui.importing) return true
  ui.menu = null
  ui.themes = false
  ui.importing = false
  return false
})
