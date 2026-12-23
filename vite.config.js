import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const base = `/${(env.VITE_BASE_PATH || '').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/')
  const apiPath = `${base}api`
  const target = env.API_PROXY_TARGET || 'http://localhost:8080'
  const proxy = {
    [apiPath]: {
      target,
      ws: true,
      changeOrigin: true,
      cookiePathRewrite: base,
      rewrite: path => `${env.API_PROXY_CONTEXT ?? '/tteonabom'}/api${path.slice(apiPath.length)}`,
      // 브라우저가 POST·PATCH·DELETE 에 붙이는 Origin(화면 주소)을 백엔드 주소로 바꾼다.
      // changeOrigin 은 Host 만 바꾸므로, 그대로 두면 Spring CORS 가 다른 출처 요청으로 보고 403(Invalid CORS request)을 낸다.
      configure: proxyServer => proxyServer.on('proxyReq', proxyReq => {
        if (proxyReq.getHeader('origin')) proxyReq.setHeader('origin', new URL(target).origin)
      }),
    },
  }

  return {
    base,
    // 테스트(vitest)가 켜져 있는 개발 서버의 라이브러리 캐시(node_modules/.vite/deps)를 지우지 않게 폴더를 나눈다.
    // 캐시가 지워지면 504 Outdated Optimize Dep 로 화면을 읽지 못해 메뉴를 눌러도 이동하지 않는다.
    ...(process.env.VITEST ? { cacheDir: 'node_modules/.vite-test' } : {}),
    plugins: [vue()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: { proxy },
    preview: { proxy },
    build: {
      rollupOptions: {
        input: {
          home: fileURLToPath(new URL('./index.html', import.meta.url)),
          attractions: fileURLToPath(new URL('./attractions.html', import.meta.url)),
          recommend: fileURLToPath(new URL('./recommend.html', import.meta.url)),
          plans: fileURLToPath(new URL('./plans.html', import.meta.url)),
          mypage: fileURLToPath(new URL('./mypage.html', import.meta.url)),
          board: fileURLToPath(new URL('./board.html', import.meta.url)),
        },
      },
    },
    test: { environment: 'jsdom', clearMocks: true, restoreMocks: true },
  }
})
