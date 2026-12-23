// @vitest-environment node
import { createServer as createHttpServer } from 'node:http'
import { createServer as createViteServer } from 'vite'
import { afterEach, expect, it, vi } from 'vitest'
import { request as httpRequest } from 'node:http'
import configure from '../vite.config'

afterEach(() => vi.unstubAllEnvs())
it.each(['/', '/tteonabom/'])('%s 배포 경로에서 API와 로그인 쿠키 경로를 함께 전달한다', async base => {
  const requests = []
  const origins = []
  const backend = createHttpServer((req, res) => {
    requests.push(req.url)
    origins.push(req.headers.origin)
    res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'JSESSIONID=fixture; Path=/tteonabom; HttpOnly; SameSite=Lax' })
    res.end(JSON.stringify({ userId: 'fixture', name: '테스트 사용자' }))
  })
  // 실시간 편집 연결: 받은 Origin 만 기록하고 끊는다.
  const socketOrigins = []
  backend.on('upgrade', (req, socket) => { socketOrigins.push(req.headers.origin); socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n') })
  let vite
  try {
    await new Promise((resolve, reject) => { backend.once('error', reject); backend.listen(0, '127.0.0.1', resolve) })
    vi.stubEnv('VITE_BASE_PATH', base)
    vi.stubEnv('API_PROXY_TARGET', 'http://127.0.0.1:' + backend.address().port)
    vi.stubEnv('API_PROXY_CONTEXT', '/tteonabom')
    const config = configure({ mode: 'test' })
    vite = await createViteServer({ ...config, configFile: false, logLevel: 'silent', server: { ...config.server, host: '127.0.0.1', port: 0, watch: null } })
    await vite.listen()
    const origin = 'http://127.0.0.1:' + vite.httpServer.address().port
    // 브라우저는 POST 에 Origin(화면 주소)을 붙인다. 백엔드(Spring CORS)가 다른 출처로 보고 403 을 내지 않도록
    // 프록시가 Origin 을 백엔드 주소로 바꿔 보내야 한다.
    const response = await fetch(origin + base + 'api/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: '{"userId":"fixture","password":"fixture"}' })
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ userId: 'fixture' })
    expect(requests).toEqual(['/tteonabom/api/sessions'])
    expect(origins).toEqual(['http://127.0.0.1:' + backend.address().port])
    expect(response.headers.get('set-cookie')).toContain('Path=' + base + ';')
    // 이 화면이 연 WebSocket 만 백엔드 주소로 바꾸고, 다른 사이트의 Origin 은 그대로 보내 백엔드가 거절하게 한다.
    for (const from of [origin, 'http://evil.example']) await new Promise(resolve => {
      const upgrade = httpRequest(origin + base + 'api/ws/plans', { headers: { Origin: from, Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==' } })
      upgrade.on('response', res => { res.resume(); resolve() }).on('error', resolve).end()
    })
    expect(socketOrigins).toEqual(['http://127.0.0.1:' + backend.address().port, 'http://evil.example'])
    for (const [page, title] of [
      ['index.html', '홈'], ['attractions.html', '지역별 관광지'], ['recommend.html', '추천 여행지'],
      ['plans.html?planId=7', '여행계획'], ['board.html', '여행정보 공유'],
      ['mypage.html?tab=invites', '마이페이지'],
    ]) {
      const entry = await fetch(origin + base + page)
      expect(entry.status).toBe(200)
      const html = await entry.text()
      expect(html).toContain('id="app"')
      expect(html).toContain('<title>TripMate | ' + title + '</title>')
      expect(html).toContain('property="og:site_name" content="TripMate"')
      expect(html).toContain('name="theme-color" content="#5b6ee8"')
      expect(html).toContain('rel="icon" href="' + base + 'img/favicon.svg?v=tripmate-5"')
      expect(html).toContain('property="og:image" content="' + base + 'img/og-tripmate.jpg"')
    }
  } finally {
    await vite?.close()
    if (backend.listening) await new Promise(resolve => backend.close(resolve))
  }
}, 15000)
