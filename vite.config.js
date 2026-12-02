import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const base = `/${(env.VITE_BASE_PATH || '').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/')
  const apiPath = `${base}api`
  const proxy = {
    [apiPath]: {
      target: env.API_PROXY_TARGET || 'http://localhost:8080',
      changeOrigin: true,
      cookiePathRewrite: base,
      rewrite: path => `${env.API_PROXY_CONTEXT ?? '/tteonabom'}/api${path.slice(apiPath.length)}`,
    },
  }

  return {
    base,
    plugins: [vue()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { proxy },
    preview: { proxy },
    build: {
      rollupOptions: {
        input: {
          home: fileURLToPath(new URL('./index.html', import.meta.url)),
          attractions: fileURLToPath(new URL('./attractions.html', import.meta.url)),
          board: fileURLToPath(new URL('./board.html', import.meta.url)),
        },
      },
    },
    test: { environment: 'jsdom', clearMocks: true, restoreMocks: true },
  }
})
