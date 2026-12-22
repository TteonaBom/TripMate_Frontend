import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { cleanup, click, input, jsonResponse, mount, settle, submit } from './helpers'

const a1 = { no: 2001, title: '해동용궁사', contentTypeId: 12, addr1: '부산 기장군', firstImage1: 'a.jpg', latitude: 35.188, longitude: 129.223 }
const a2 = { no: 2002, title: '부산 감천문화마을', contentTypeId: 12, addr1: '부산 사하구', latitude: 35.097, longitude: 129.01 }
const course = {
  courseId: 7, videoId: 'abcDEF12_-3', url: 'https://www.youtube.com/watch?v=abcDEF12_-3', category: 'YOUTUBER', channelId: 'UCkwak',
  title: '[EP.12] 부산 1박2일', episode: 'EP.12', channelTitle: '곽튜브', thumbnailUrl: 'h.jpg', regionName: '부산', extractedBy: 'DESCRIPTION', placeCount: 3, matchedCount: 2,
  places: [
    { visitOrder: 1, placeName: '해동 용궁사', timestampSec: 83, matchType: 'EXACT', attraction: a1 },
    { visitOrder: 2, placeName: '처음 보는 카페', timestampSec: 310, matchType: 'NONE', attraction: null },
    { visitOrder: 3, placeName: '감천문화마을', timestampSec: 3723, matchType: 'SIMILAR', attraction: a2 },
  ],
}
const page = (items, total = items.length) => jsonResponse({ items, page: 1, size: 12, total })
const kwak = { channelId: 'UCkwak', title: '곽튜브', courseCount: 1 }
/** 채널 버튼 요청은 channels, 코스 목록 요청은 items 로 답하는 가짜 서버 */
const api = (items, channels = [kwak]) => vi.fn(async url => String(url).includes('/channels') ? jsonResponse(channels) : page(items))

/** request() 가 붙이는 주소 앞부분을 떼고 api/… 부터 비교한다. */
const path = url => String(url).slice(String(url).indexOf('api/'))
let router
beforeEach(() => { vi.resetModules(); localStorage.clear() })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

async function setup(fetch) {
  vi.stubGlobal('fetch', fetch)
  const { default: RecommendSection } = await import('../src/components/home/RecommendSection.vue')
  router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: { render: () => null } },
    { path: '/attractions.html', name: 'attractions', component: { render: () => null } },
    { path: '/plans.html', name: 'plans', component: { render: () => null } },
  ] })
  await router.push('/'); await router.isReady()
  return mount(RecommendSection, { plugins: [router] })
}
const tab = name => [...document.querySelectorAll('[role="tab"]')].find(el => el.textContent.trim() === name)
const method = name => [...document.querySelectorAll('.reco-method')].find(el => el.querySelector('strong').textContent.includes(name))
const draft = () => JSON.parse(localStorage.getItem('tripPlanDraft'))

it('출처·회차와 담을 수 있는 장소 도우미', async () => {
  const { courseSource, planItems } = await import('../src/services/youtube')
  expect(courseSource(course)).toBe('곽튜브 · EP.12')
  expect(courseSource({ category: 'VARIETY', channelTitle: '', episode: null })).toBe('예능')
  const duplicate = [...course.places, { ...course.places[0], visitOrder: 4 }]
  expect(planItems(duplicate)).toEqual([
    { no: 2001, title: '해동용궁사', addr: '부산 기장군', type: '12', image: 'a.jpg', lat: 35.188, lng: 129.223 },
    { no: 2002, title: '부산 감천문화마을', addr: '부산 사하구', type: '12', image: '', lat: 35.097, lng: 129.01 },
  ])
})

it('처음에는 TripMate 추천 6곳을 보여 주고 카드를 누르면 지역별 관광지로 간다', async () => {
  const fetch = vi.fn()
  await setup(fetch)
  expect(tab('TripMate 추천').getAttribute('aria-selected')).toBe('true')
  const cards = document.querySelectorAll('.reco-card')
  expect(cards).toHaveLength(6)
  cards[1].click(); await settle()
  expect(router.currentRoute.value.fullPath).toBe('/attractions.html?area=6')
  expect(fetch).not.toHaveBeenCalled()
})

it('유튜브 방식을 고르면 여행 유튜버 탭의 채널 버튼과 코스 카드를 불러온다', async () => {
  const fetch = vi.fn(async url => {
    const text = String(url)
    if (text.includes('/channels')) return jsonResponse(text.includes('YOUTUBER') ? [kwak, { channelId: 'UCpani', title: '빠니보틀', courseCount: 2 }] : [])
    return page(text.includes('YOUTUBER') ? [course] : [])
  })
  await setup(fetch)
  method('유튜브').click(); await settle()
  const urls = () => fetch.mock.calls.map(([url]) => path(url))
  expect(urls()).toContain('api/youtube-courses/channels?category=YOUTUBER')
  expect(urls()).toContain('api/youtube-courses?category=YOUTUBER&page=1&size=12')
  expect(tab('여행 유튜버').getAttribute('aria-selected')).toBe('true')
  expect([...document.querySelectorAll('.reco-channels button')].map(b => b.textContent)).toEqual(['전체', '곽튜브1', '빠니보틀2'])
  const card = document.querySelector('.course-card')
  expect(card.querySelector('.course-source').textContent).toBe('출처: 곽튜브 · EP.12')
  expect(card.querySelector('.course-video').getAttribute('href')).toBe(course.url)
  expect(card.querySelectorAll('.course-add')).toHaveLength(2)
  expect(card.textContent).toContain('처음 보는 카페')

  document.querySelectorAll('.reco-channels button')[2].click(); await settle()
  expect(urls().at(-1)).toBe('api/youtube-courses?category=YOUTUBER&channelId=UCpani&page=1&size=12')
  expect(document.querySelectorAll('.reco-channels button')[2].getAttribute('aria-pressed')).toBe('true')

  tab('예능').click(); await settle()
  expect(urls()).toContain('api/youtube-courses?category=VARIETY&page=1&size=12')
  expect(document.querySelector('.reco-channels')).toBeNull()
  expect(document.querySelector('.reco-empty').textContent).toContain('아직 예능 코스가 없어요')
  const calls = fetch.mock.calls.length
  tab('여행 유튜버').click(); await settle()
  expect(fetch).toHaveBeenCalledTimes(calls)
})

it('코스가 더 있으면 다음 쪽을 이어 붙인다', async () => {
  const second = { ...course, courseId: 8, title: '강릉 여행' }
  const fetch = vi.fn(async url => {
    const text = String(url)
    if (text.includes('/channels')) return jsonResponse([kwak])
    return page(text.includes('page=2') ? [second] : [course], 13)
  })
  await setup(fetch)
  tab('여행 유튜버').click(); await settle()
  await click('코스 더 보기 (1/13)')
  expect(String(fetch.mock.calls.at(-1)[0])).toContain('page=2')
  expect([...document.querySelectorAll('.course-card h3')].map(h => h.textContent)).toEqual(['[EP.12] 부산 1박2일', '강릉 여행'])
  expect(fetch.mock.calls.filter(([url]) => String(url).includes('/channels'))).toHaveLength(1)
})

it('게임 선택 시 두 게임을 보여 주고 TripMate 추천으로 돌아갈 수 있다', async () => {
  await setup(vi.fn())
  method('게임').click(); await settle()
  expect(method('게임').getAttribute('aria-pressed')).toBe('true')
  expect(document.querySelector('.game-options').textContent).toContain('지도 다트')
  expect(document.querySelector('.game-options').textContent).toContain('룰렛')
  expect(document.querySelector('.reco-tabs')).toBeNull()
  method('TripMate').click(); await settle()
  expect(tab('TripMate 추천').getAttribute('aria-selected')).toBe('true')
})

it('비회원도 코스 전체를 내 여행 계획 초안에 담고 여행계획으로 이동한다', async () => {
  await setup(api([course]))
  tab('여행 유튜버').click(); await settle()
  await click('코스 전체 담기'); await settle()
  expect(draft()).toMatchObject({ planId: null, title: '[EP.12] 부산 1박2일', dirty: true })
  expect(draft().items.map(item => item.no)).toEqual([2001, 2002])
  expect(router.currentRoute.value.fullPath).toBe('/plans.html?draft=1')
})

it('장소 하나를 담으면 쓰던 새 계획 초안에 이어서 담고 중복은 건너뛴다', async () => {
  localStorage.setItem('tripPlanDraft', JSON.stringify({ planId: null, title: '내 부산 여행', startDate: '2026-12-24', endDate: '', budget: '', memo: '', items: [{ no: 2002, title: '부산 감천문화마을' }], savedOrder: null, dirty: true }))
  await setup(api([course]))
  tab('여행 유튜버').click(); await settle()
  document.querySelectorAll('.course-add')[0].click(); await settle()
  expect(draft()).toMatchObject({ title: '내 부산 여행', startDate: '2026-12-24' })
  expect(draft().items.map(item => item.no)).toEqual([2002, 2001])

  await router.push('/')
  document.querySelectorAll('.course-add')[1].click(); await settle()
  expect(router.currentRoute.value.fullPath).toBe('/')
  expect(document.querySelector('.reco-notice').textContent).toContain('이미')
})

it('저장한 계획을 수정 중이면 먼저 묻고, 취소하면 담지 않는다', async () => {
  const editingDraft = { planId: 5, title: '수정 중', items: [{ no: 1 }], savedOrder: [1], dirty: true }
  localStorage.setItem('tripPlanDraft', JSON.stringify(editingDraft))
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  await setup(api([course]))
  tab('여행 유튜버').click(); await settle()
  await click('코스 전체 담기'); await settle()
  expect(confirm).toHaveBeenCalled()
  expect(draft()).toEqual(editingDraft)
  expect(router.currentRoute.value.fullPath).toBe('/')
})

it('로그인하면 현재 탭 분류로 영상 코스를 추가한다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'owner', name: '작성자' }))
  let items = []
  const fetch = vi.fn(async (url, options = {}) => {
    if (options.method === 'POST') { items = [course]; return jsonResponse(course) }
    return String(url).includes('/channels') ? jsonResponse([]) : page(items)
  })
  await setup(fetch)
  tab('예능').click(); await settle()
  await input('#collect-VARIETY', 'https://youtu.be/abcDEF12_-3')
  await submit('.course-collect'); await settle()
  const post = fetch.mock.calls.find(([, options]) => options?.method === 'POST')
  expect(JSON.parse(post[1].body)).toEqual({ url: 'https://youtu.be/abcDEF12_-3', category: 'VARIETY' })
  expect(document.querySelectorAll('.course-card')).toHaveLength(1)
})

it('관리자는 채널을 등록하고 새 영상을 한꺼번에 수집한다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'admin', name: '관리자', role: 'ADMIN' }))
  let channels = []
  let items = []
  const fetch = vi.fn(async (url, options = {}) => {
    const text = path(url)
    if (text === 'api/youtube-channels' && options.method === 'POST') {
      channels = [{ channelId: 'UCkwak', title: '곽튜브', handle: '@kwaktube', category: 'YOUTUBER', courseCount: 0, lastCollectedAt: null }]
      return jsonResponse(channels[0], 201)
    }
    if (text === 'api/youtube-channels') return jsonResponse(channels)
    if (text.startsWith('api/youtube-channels/UCkwak/collect')) {
      items = [course]; channels[0].courseCount = 1
      return jsonResponse({ channelId: 'UCkwak', title: '곽튜브', checked: 20, alreadyCollected: 30, saved: 1, skipped: 18, overseas: 7, failed: 1, stoppedReason: null })
    }
    if (text.includes('/channels')) return jsonResponse(items.length ? [kwak] : [])
    return page(items)
  })
  await setup(fetch)
  tab('여행 유튜버').click(); await settle()
  expect(document.querySelector('.channel-admin summary').textContent).toContain('여행 유튜버 채널 관리')
  await input('.channel-admin-form input', 'https://www.youtube.com/@kwaktube')
  await submit('.channel-admin-form'); await settle()
  const post = fetch.mock.calls.find(([url, options]) => path(url) === 'api/youtube-channels' && options?.method === 'POST')
  expect(JSON.parse(post[1].body)).toEqual({ channel: 'https://www.youtube.com/@kwaktube', category: 'YOUTUBER' })
  expect(document.querySelector('.channel-admin-list').textContent).toContain('곽튜브')

  await click('새 영상 수집'); await settle()
  expect(fetch.mock.calls.some(([url, options]) => path(url) === 'api/youtube-channels/UCkwak/collect?max=20&refresh=false' && options?.method === 'POST')).toBe(true)
  expect(document.querySelector('.channel-admin-msg').textContent).toBe('곽튜브: 새 영상 20개 중 1개 코스 저장, 이미 확인 30개, 해외 여행 7개, 장소 부족 18개, 실패 1개')
  expect(document.querySelectorAll('.course-card')).toHaveLength(1)
  expect(document.querySelector('.channel-admin-list').textContent).toContain('코스 1개')
})

it('일반 회원에게는 채널 관리가 보이지 않는다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'user', name: '회원' }))
  await setup(api([]))
  tab('여행 유튜버').click(); await settle()
  expect(document.querySelector('.channel-admin')).toBeNull()
  expect(document.querySelector('.course-collect')).not.toBeNull()
})

it('관리자는 확인을 거쳐 코스를 삭제한다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'admin', name: '관리자', role: 'ADMIN' }))
  let items = [course]
  const fetch = vi.fn(async (url, options = {}) => {
    const text = path(url)
    if (text === 'api/youtube-courses/7' && options.method === 'DELETE') { items = []; return jsonResponse(null, 204) }
    if (text === 'api/youtube-channels') return jsonResponse([])
    if (text.includes('/channels')) return jsonResponse(items.length ? [kwak] : [])
    return page(items)
  })
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  await setup(fetch)
  tab('여행 유튜버').click(); await settle()
  const button = () => document.querySelector('.course-delete')
  expect(button().getAttribute('aria-label')).toBe('[EP.12] 부산 1박2일 코스 삭제')

  button().click(); await settle()
  expect(fetch.mock.calls.some(([, options]) => options?.method === 'DELETE')).toBe(false)
  button().click(); await settle()
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(fetch.mock.calls.some(([url, options]) => path(url) === 'api/youtube-courses/7' && options?.method === 'DELETE')).toBe(true)
  expect(document.querySelector('.reco-notice').textContent).toBe('코스를 삭제했어요.')
  expect(document.querySelectorAll('.course-card')).toHaveLength(0)
})

it('일반 회원과 비회원에게는 코스 삭제 버튼이 없다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'user', name: '회원' }))
  await setup(api([course]))
  tab('여행 유튜버').click(); await settle()
  expect(document.querySelector('.course-card')).not.toBeNull()
  expect(document.querySelector('.course-delete')).toBeNull()
})

it('헤더의 추천 여행지는 /recommend.html 페이지로 가고, 예전 유튜브 주소도 그 페이지로 보낸다', async () => {
  vi.stubGlobal('fetch', api([course]))
  window.matchMedia = vi.fn(() => ({ matches: true }))
  window.scrollTo = vi.fn()
  const { router: appRouter } = await import('../src/router/index.js')
  const { default: SiteHeader } = await import('../src/components/SiteHeader.vue')
  const { default: RecommendView } = await import('../src/views/RecommendView.vue')

  await appRouter.push('/youtube.html'); await appRouter.isReady()
  expect(appRouter.currentRoute.value.name).toBe('recommend')
  expect(appRouter.currentRoute.value.path).toBe('/recommend.html')

  await mount(SiteHeader, { props: { page: 'recommend' }, plugins: [appRouter] })
  const link = [...document.querySelectorAll('.nav-link')].find(a => a.textContent.trim() === '추천 여행지')
  expect(link.getAttribute('href')).toBe('/recommend.html')
  expect(link.classList.contains('active')).toBe(true)

  await mount(RecommendView, { plugins: [appRouter] })
  // 제목은 페이지 위쪽 큰 제목 하나만 둔다.
  expect(document.querySelector('.page-hero h1').textContent).toBe('추천 여행지')
  expect(document.querySelector('#recommend .section-title')).toBeNull()
  expect(document.querySelectorAll('.reco-method')).toHaveLength(3)
})
