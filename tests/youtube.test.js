import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { cleanup, click, input, jsonResponse, mount, settle, submit } from './helpers'

vi.mock('../src/components/attractions/PlanMap.vue', () => ({ default: { props: ['items'], render() { return null } } }))

const summary = { courseId: 7, videoId: 'abcDEF12_-3', url: 'https://www.youtube.com/watch?v=abcDEF12_-3', title: '부산 1박2일', channelTitle: '여행채널', thumbnailUrl: 'h.jpg', regionName: '부산', extractedBy: 'DESCRIPTION', placeCount: 3, matchedCount: 2 }
const detail = {
  ...summary,
  places: [
    { visitOrder: 1, placeName: '해동 용궁사', timestampSec: 83, matchType: 'EXACT', attraction: { no: 2001, title: '해동용궁사', contentTypeId: 12, addr1: '부산 기장군', latitude: 35.188, longitude: 129.223 } },
    { visitOrder: 2, placeName: '처음 보는 카페', timestampSec: 310, matchType: 'NONE', attraction: null },
    { visitOrder: 3, placeName: '감천문화마을', timestampSec: 3723, matchType: 'SIMILAR', attraction: { no: 2002, title: '부산 감천문화마을', contentTypeId: 12, addr1: '부산 사하구', latitude: 35.097, longitude: 129.01 } },
  ],
}

let router
beforeEach(() => { vi.resetModules(); localStorage.clear() })
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

async function setup(fetch) {
  vi.stubGlobal('fetch', fetch)
  const { default: YoutubeView } = await import('../src/views/YoutubeView.vue')
  router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/youtube.html', component: { render: () => null } },
    { path: '/attractions.html', component: { render: () => null } },
  ] })
  await router.push('/youtube.html'); await router.isReady()
  return mount(YoutubeView, { plugins: [router] })
}

it('시간·퍼가기 주소·지도 좌표 도우미', async () => {
  const { formatTime, embedUrl, coursePoints } = await import('../src/services/youtube')
  expect(formatTime(83)).toBe('1:23')
  expect(formatTime(3723)).toBe('1:02:03')
  expect(formatTime(null)).toBe('')
  expect(embedUrl('abc')).toBe('https://www.youtube-nocookie.com/embed/abc')
  expect(embedUrl('abc', 83)).toBe('https://www.youtube-nocookie.com/embed/abc?start=83&autoplay=1')
  const duplicate = { ...detail, places: [...detail.places, { ...detail.places[0], visitOrder: 4 }] }
  expect(coursePoints(duplicate).map(p => p.no)).toEqual([2001, 2002])
})

it('코스 목록을 보여 주고 상세에서 타임스탬프로 영상 재생 위치를 바꾼다', async () => {
  const fetch = vi.fn(async url => String(url).includes('youtube-courses/7')
    ? jsonResponse(detail) : jsonResponse({ items: [summary], total: 1, page: 1, size: 12 }))
  const root = await setup(fetch)

  expect(root.querySelector('.yt-card').textContent).toContain('부산 1박2일')
  expect(root.querySelector('.yt-card').textContent).toContain('관광지 연결 2곳')
  root.querySelector('.yt-card').click(); await settle()

  const names = [...document.querySelectorAll('.yt-place-head strong')].map(el => el.textContent)
  expect(names).toEqual(['해동용궁사', '처음 보는 카페', '부산 감천문화마을'])
  expect(document.querySelector('.yt-player iframe').src).toBe('https://www.youtube-nocookie.com/embed/abcDEF12_-3')
  document.querySelectorAll('.yt-time')[2].click(); await settle()
  expect(document.querySelector('.yt-player iframe').src).toContain('start=3723')
})

it('로그인하지 않으면 코스를 뽑지 않고 로그인 창을 연다', async () => {
  const fetch = vi.fn(async () => jsonResponse({ items: [], total: 0, page: 1, size: 12 }))
  const root = await setup(fetch)
  expect(root.textContent).toContain('아직 모은 코스가 없어요')

  await input('input[aria-label="유튜브 영상 주소"]', 'https://youtu.be/abcDEF12_-3')
  await submit('.yt-form')

  const { useAuth } = await import('../src/stores/auth')
  expect(useAuth().modal.value).toBe('login')
  expect(fetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
})

it('로그인하면 주소로 코스를 뽑아 상세를 열고, 서버 오류는 그대로 보여 준다', async () => {
  const fetch = vi.fn(async (url, options) => {
    if (options?.method === 'POST') {
      const { url: video } = JSON.parse(options.body)
      return video.includes('bad') ? jsonResponse({ message: 'YouTube API 키가 설정되지 않았습니다.' }, 503) : jsonResponse(detail, 201)
    }
    return jsonResponse({ items: [summary], total: 1, page: 1, size: 12 })
  })
  const root = await setup(fetch)
  const { useAuth } = await import('../src/stores/auth')
  useAuth().setUser({ userId: 'owner', name: '여행자' }); await settle()

  await input('input[aria-label="유튜브 영상 주소"]', 'https://youtu.be/bad')
  await submit('.yt-form')
  expect(root.textContent).toContain('YouTube API 키가 설정되지 않았습니다.')

  await input('input[aria-label="유튜브 영상 주소"]', 'https://youtu.be/abcDEF12_-3')
  await submit('.yt-form')
  const post = fetch.mock.calls.filter(([, options]) => options?.method === 'POST').at(-1)
  expect(JSON.parse(post[1].body)).toEqual({ url: 'https://youtu.be/abcDEF12_-3' })
  expect(document.querySelector('.modal-title').textContent).toBe('부산 1박2일')
})

it('여행 계획으로 가져가면 연결된 관광지만 초안에 담고 계획 화면으로 이동한다', async () => {
  const fetch = vi.fn(async url => String(url).includes('youtube-courses/7')
    ? jsonResponse(detail) : jsonResponse({ items: [summary], total: 1, page: 1, size: 12 }))
  const root = await setup(fetch)
  root.querySelector('.yt-card').click(); await settle()

  await click('여행 계획으로 가져가기 (2곳)')
  await settle()

  const draft = JSON.parse(localStorage.getItem('tripPlanDraft'))
  expect(draft.title).toBe('부산 1박2일')
  expect(draft.items.map(item => [item.no, item.lat, item.lng])).toEqual([[2001, 35.188, 129.223], [2002, 35.097, 129.01]])
  expect(router.currentRoute.value.fullPath).toBe('/attractions.html#planSection')
})

it('작성 중인 계획이 있으면 덮어쓰기 전에 묻고, 취소하면 그대로 둔다', async () => {
  const { copyToPlanDraft } = await import('../src/services/youtube')
  localStorage.setItem('tripPlanDraft', JSON.stringify({ title: '내 계획', items: [{ no: 1, lat: 35, lng: 129 }], dirty: true }))

  expect(copyToPlanDraft(detail, () => false)).toBeNull()
  expect(JSON.parse(localStorage.getItem('tripPlanDraft')).title).toBe('내 계획')
  expect(copyToPlanDraft(detail, () => true)).toBe(2)
  expect(copyToPlanDraft({ places: [detail.places[1]] }, () => true)).toBe(0)
})
