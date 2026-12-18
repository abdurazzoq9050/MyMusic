import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource-variable/onest'
import '@fontsource-variable/unbounded'
import './themes.css'
import './style.css'
import App from './App.vue'
import { router } from './router'
import { setupNative } from './native'

const app = createApp(App).use(createPinia())
setupNative()
// Sign-ins of the Spotify mode, which is gone.
for (const key of Object.keys(localStorage)) if (key.startsWith('razzmuzz:spotify-')) localStorage.removeItem(key)
app.use(router).mount('#app')
