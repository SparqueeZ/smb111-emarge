import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Préfixe '' : lit aussi les variables sans VITE_, qui restent côté outil et ne vont pas dans le bundle.
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [vue(), vueDevTools()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      // Même schéma qu'en production : /api servi sur le même hôte que la SPA.
      proxy: {
        '/api': env.API_PROXY_TARGET ?? 'http://localhost:8000',
      },
    },
  }
})
