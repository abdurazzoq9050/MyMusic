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
app.use(router).mount('#app')
