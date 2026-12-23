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
      configure: proxyServer => {
        proxyServer.on('proxyReq', proxyReq => {
          if (proxyReq.getHeader('origin')) proxyReq.setHeader('origin', new URL(target).origin)
        })
        // 실시간 편집(WebSocket)도 같다. 바꾸지 않으면 5173 이 사용 중이라 5174 로 켜졌을 때 백엔드가 연결을 거절한다.
        // 다른 사이트가 로그인 쿠키로 연결하지 못하게, 이 화면에서 보낸 요청만 바꾼다.
        proxyServer.on('proxyReqWs', (proxyReq, req) => {
          if (URL.parse(req.headers.origin)?.host === req.headers.host) proxyReq.setHeader('origin', new URL(target).origin)
        })
      },
    },
  }

  return {
    base,
    // 프록시 테스트가 별도 Vite 서버를 띄울 때 개발 서버의 의존성 캐시를 지우지 않도록 한다.
    cacheDir: mode === 'test' ? 'node_modules/.vite-test' : 'node_modules/.vite',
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
