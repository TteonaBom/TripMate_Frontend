import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { cleanup, click, input, jsonResponse, mount, settle, submit } from './helpers'

vi.mock('../src/components/attractions/AttractionMap.vue', () => ({ default: { render: () => null } }))
vi.mock('chart.js/auto', () => { throw new Error('504 Outdated Optimize Dep') })
beforeEach(() => { vi.resetModules(); localStorage.clear() })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const attraction = (no, title) => ({ no, title, latitude: 35, longitude: 129, contentTypeId: 12 })
async function setup(path) {
  const { default: AttractionsView } = await import('../src/views/AttractionsView.vue')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/attractions.html', name: 'attractions', component: AttractionsView }] })
  await router.push(path); await router.isReady()
  await mount(AttractionsView, { plugins: [router] })
  return router
}
function basicApi(url) {
  if (url.includes('/sidos/') && url.includes('/guguns')) return jsonResponse([{ gugunCode: 1, gugunName: '강서구' }])
  if (url.endsWith('/sidos')) return jsonResponse([{ sidoCode: 6, sidoName: '부산' }, { sidoCode: 39, sidoName: '제주' }])
  if (url.includes('/stats')) return jsonResponse([{ contentTypeId: 12, count: 55 }])
  return null
}
it('차트 모듈을 불러오지 못해도 헤더에서 지역별 관광지로 이동하고 검색할 수 있다', async () => {
  const { default: SiteHeader } = await import('../src/components/SiteHeader.vue')
  const { router: site } = await import('../src/router')
  const router = createRouter({ history: createMemoryHistory(), routes: site.options.routes })
  vi.stubGlobal('fetch', vi.fn(async url => basicApi(url) || jsonResponse({ items: [attraction(1, '해운대')], total: 1 })))
  await router.push('/board.html')
  await mount({ render: () => [h(SiteHeader), h(RouterView)] }, { plugins: [router] })
  document.querySelector('nav a[href="/attractions.html"]').click()
  await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('지역별 관광지 정보'))
  await input('#sido', '6', 'change')
  await vi.waitFor(() => expect(document.querySelector('.chart-empty')?.textContent).toContain('차트를 불러올 수 없습니다'))
  expect(document.querySelector('.place-item').textContent).toContain('해운대')
})
it('기존 URL의 검색 조건을 복원하고 더 보기 결과를 이어 붙인다', async () => {
  vi.stubGlobal('fetch', vi.fn(async url => basicApi(url) || jsonResponse(url.includes('page=2') ? { items: [attraction(2, '두 번째 관광지')], total: 2 } : { items: [attraction(1, '첫 관광지')], total: 2 })))
  const router = await setup('/attractions.html?area=6&sigungu=1&type=12&q=부산')
  expect(document.querySelector('#sido').value).toBe('6')
  expect(document.querySelector('#sigungu').value).toBe('1')
  expect(document.querySelector('#keyword').value).toBe('부산')
  document.querySelector('.load-more').click(); await settle()
  expect(document.querySelectorAll('.place-item')).toHaveLength(2)
  await input('#keyword', '바다'); await submit('.keyword-box')
  expect(router.currentRoute.value.query.q).toBe('바다')
  expect(fetch.mock.calls.some(([url]) => url.includes('gugun=1') && url.includes('type=12'))).toBe(true)
})
it('늦게 도착한 이전 검색 결과가 새 검색을 덮지 않는다', async () => {
  let resolveOld
  vi.stubGlobal('fetch', vi.fn(url => {
    const basic = basicApi(url)
    if (basic) return Promise.resolve(basic)
    const keyword = new URL(url, 'http://localhost').searchParams.get('keyword')
    if (keyword === 'old') return new Promise(resolve => { resolveOld = resolve })
    return Promise.resolve(jsonResponse({ items: [attraction(2, '새 검색 결과')], total: 1 }))
  }))
  const router = await setup('/attractions.html?q=old')
  await router.replace('/attractions.html?q=new'); await settle()
  expect(document.querySelector('.place-item').textContent).toContain('새 검색 결과')
  resolveOld(jsonResponse({ items: [attraction(1, '이전 검색 결과')], total: 1 })); await settle()
  expect(document.querySelector('.place-item').textContent).not.toContain('이전 검색 결과')
})
it('검색 실패를 표시하고 재시도할 수 있다', async () => {
  let attempt = 0
  vi.stubGlobal('fetch', vi.fn(async url => basicApi(url) || (++attempt === 1 ? jsonResponse({ message: '잠시 후 다시 검색해 주세요.' }, 503) : jsonResponse({ items: [attraction(1, '복구한 결과')], total: 1 }))))
  await setup('/attractions.html?q=부산')
  expect(document.querySelector('.list-empty.error').textContent).toContain('잠시 후')
  await click('다시 시도', document.querySelector('.place-list'))
  expect(document.querySelector('.place-item').textContent).toContain('복구한 결과')
})
