import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { cleanup, click, input, jsonResponse, mount, settle, submit } from './helpers'

beforeEach(() => { vi.resetModules(); localStorage.clear() })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const haeundae = { no: 58935, title: '해운대해수욕장', type: '관광지', region: '부산 해운대구', image: 'http://img/haeundae.jpg' }
const dongbaek = { no: 58930, title: '해운대 동백섬', type: '관광지', region: '부산 해운대구', image: null }
const chatBodies = fetch => fetch.mock.calls.filter(([url]) => url === '/api/ai/chat').map(([, options]) => JSON.parse(options.body))

async function ask(text) {
  await input('[aria-label="질문"]', text)
  await submit('.ai-form')
}

it('같은 대화 번호로 이어서 묻고, 새 대화를 누르면 화면을 지우고 번호를 바꾼다', async () => {
  const fetch = vi.fn().mockImplementation(async () => jsonResponse({ answer: '답변', toolCalls: [], places: [] }))
  vi.stubGlobal('fetch', fetch)
  const { default: AiChat } = await import('../src/components/AiChat.vue')
  await mount(AiChat); await click('AI 여행 도우미')
  // 아직 대화가 없으면 '새 대화' 버튼도 없다
  expect([...document.querySelectorAll('button')].some(b => b.textContent.trim() === '새 대화')).toBe(false)

  await ask('해운대 맛집 알려줘')
  await ask('거기서 가까운 카페는?')
  const [first, second] = chatBodies(fetch)
  expect(first).toEqual({ message: '해운대 맛집 알려줘', conversationId: expect.stringMatching(/^[A-Za-z0-9-]{1,64}$/) })
  expect(second.conversationId).toBe(first.conversationId)
  expect(document.querySelectorAll('.ai-msg.me')).toHaveLength(2)

  await click('새 대화')
  expect(document.querySelectorAll('.ai-msg.me')).toHaveLength(0)
  await ask('경주 관광지')
  expect(chatBodies(fetch)[2].conversationId).not.toBe(first.conversationId)
})

it('답변에 나온 장소를 카드로 보여 주고, + 담기는 여행계획 선택 창을, 지도 버튼은 지역별 관광지 검색을 연다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'tester', name: '여행자' }))
  const fetch = vi.fn().mockImplementation(async url => {
    if (url === '/api/ai/chat') return jsonResponse({ answer: '**해운대해수욕장**과 해운대 동백섬을 추천해요.', toolCalls: [{ name: 'searchNearby', success: true, arguments: {} }], places: [haeundae, dongbaek] })
    if (url === '/api/plans') return jsonResponse([])
    return jsonResponse({})
  })
  vi.stubGlobal('fetch', fetch)
  const { default: AiChat } = await import('../src/components/AiChat.vue')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', name: 'home', component: { render: () => null } }, { path: '/attractions.html', name: 'attractions', component: { render: () => null } }] })
  await router.push('/'); await router.isReady()
  await mount(AiChat, { plugins: [router] }); await click('AI 여행 도우미')
  await ask('해운대 볼거리')

  const cards = document.querySelectorAll('.ai-places li')
  expect(cards).toHaveLength(2)
  expect(cards[0].querySelector('strong').textContent).toBe('해운대해수욕장')
  expect(cards[0].querySelector('small').textContent).toBe('관광지 · 부산 해운대구')
  expect(cards[0].querySelector('img').getAttribute('src')).toBe('http://img/haeundae.jpg')
  expect(cards[1].querySelector('img')).toBeNull() // 사진이 없으면 아이콘
  expect(document.querySelector('.ai-tools').textContent).toContain('주변 검색')

  cards[1].querySelector('.ai-place-add').click(); await settle(); await settle()
  expect(document.querySelector('.plan-picker .modal-title').textContent).toBe('여행계획에 담기')
  expect(document.querySelector('.plan-picker').textContent).toContain('해운대 동백섬')
  // 담기 창이 열려 있을 때 Esc 는 채팅 창을 닫지 않는다
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await settle()
  expect(document.querySelector('#aiPanel').hidden).toBe(false)

  document.querySelector('.ai-place-map').click(); await settle()
  expect(router.currentRoute.value.name).toBe('attractions')
  expect(router.currentRoute.value.query).toEqual({ q: '해운대해수욕장' })
  expect(document.querySelector('#aiPanel').hidden).toBe(true)
})

it('로그아웃하면(사용자가 바뀌면) 앞 대화를 화면에서 지우고 새 대화 번호로 묻는다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'tester', name: '여행자' }))
  const fetch = vi.fn().mockImplementation(async () => jsonResponse({ answer: '내 계획 답변', toolCalls: [], places: [] }))
  vi.stubGlobal('fetch', fetch)
  const { default: AiChat } = await import('../src/components/AiChat.vue')
  const { useAuth } = await import('../src/stores/auth')
  await mount(AiChat); await click('AI 여행 도우미')
  await ask('내 계획 보여줘')
  expect(document.querySelectorAll('.ai-msg.bot')).toHaveLength(2) // 인사 + 답변

  useAuth().setUser(null); await settle()
  expect(document.querySelectorAll('.ai-msg.me')).toHaveLength(0)
  await ask('부산 맛집')
  const [before, after] = chatBodies(fetch)
  expect(after.conversationId).not.toBe(before.conversationId)
})
