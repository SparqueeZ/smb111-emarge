import { createApp } from 'vue'
import { createPinia } from 'pinia'

// Polices embarquées : aucune dépendance à un CDN (DAT §2, condition 7).
import '@fontsource/atkinson-hyperlegible-next/400.css'
import '@fontsource/atkinson-hyperlegible-next/600.css'
import '@fontsource/atkinson-hyperlegible-next/700.css'
import '@fontsource/atkinson-hyperlegible-next/800.css'
import '@fontsource/atkinson-hyperlegible-mono/400.css'
import '@fontsource/atkinson-hyperlegible-mono/500.css'
import './assets/styles/tokens.css'
import './assets/styles/base.css'
import './assets/styles/components.css'

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
