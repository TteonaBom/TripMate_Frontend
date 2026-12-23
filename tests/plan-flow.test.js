import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, createWebHistory, RouterView } from 'vue-router'
import { cleanup, click, input, jsonResponse, mount, settle, submit } from './helpers'

vi.mock('../src/components/attractions/AttractionMap.vue', () => ({ default: { render: () => null } }))
vi.mock('../src/components/attractions/AttractionChart.vue', () => ({ default: { render: () => null } }))
vi.mock('../src/components/plans/PlanMap.vue', () => ({ default: { render: () => null } }))

const owner = { id: 'tester', name: '여행자' }
const place = { no: 21, title: '해운대', latitude: 35, longitude: 129, contentTypeId: 12 }
let plans
beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  localStorage.setItem('session', JSON.stringify(owner))
  plans = []
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    const data = options.body && JSON.parse(options.body)
    if (url === '/api/sidos') return jsonResponse([])
    if (url === '/api/members/me/favorites/ids') return jsonResponse([])
    if (url.startsWith('/api/attractions?')) return jsonResponse({ items: [place], total: 1 })
    if (url === '/api/attractions/21') return jsonResponse(place)
    if (url === '/api/plans') {
      if (!data) return jsonResponse(plans.map(p => ({ ...p, placeCount: p.places.length })))
      const plan = { ...data, planId: 7, places: data.attractionNos.map(attractionNo => ({ ...place, attractionNo })) }
      plans.push(plan)
      return jsonResponse(plan, 201)
    }
    const plan = plans.find(p => url === '/api/plans/' + p.planId || url === '/api/plans/' + p.planId + '/places')
    if (!plan) return jsonResponse({ message: '없는 계획' }, 404)
    if (options.method === 'PUT') {
      if (data.attractionNos) plan.places = data.attractionNos.map(no => plan.places.find(p => p.attractionNo === no))
      Object.assign(plan, data)
    }
    if (url.endsWith('/places')) {
      if (plan.places.some(p => p.attractionNo === data.attractionNo)) return jsonResponse({ message: '이미 담은 관광지입니다.' }, 409)
      plan.places.push({ ...place, attractionNo: data.attractionNo })
      return jsonResponse(plan, 201)
    }
    return jsonResponse(plan)
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

async function setup(path, history = createMemoryHistory()) {
  const { default: AttractionsView } = await import('../src/views/AttractionsView.vue')
  const { default: PlansView } = await import('../src/views/PlansView.vue')
  const router = createRouter({ history, routes: [
    { path: '/attractions.html', name: 'attractions', component: AttractionsView },
    { path: '/plans.html', name: 'plans', component: PlansView },
  ] })
  await router.push(path)
  await mount(RouterView, { plugins: [router] })
  return router
}

it('장소 없이 만든 계획에서 관광지로 이동해 담고, 계속 담기와 계획 이동을 모두 제공한다', async () => {
  const router = await setup('/plans.html')
  expect(document.querySelector('.plan-form')).toBeNull()
  await click('새 여행계획 만들기')
  await input('#planTitle', '부산 여행')
  await input('#planStart', '2026-12-10')
  expect(document.querySelector('#planEnd').required).toBe(true)
  expect(document.querySelector('.plan-form button[type=submit]').disabled).toBe(true)
  await submit('.plan-form')
  expect(plans).toHaveLength(0)
  await input('#planEnd', '2026-12-11')
  await input('#planBudget', '300000')
  await input('#planMemo', '기차')
  await submit('.plan-form')
  expect(plans[0]).toMatchObject({ title: '부산 여행', startDate: '2026-12-10', budget: 300000, memo: '기차', attractionNos: [] })
  await click('관광지 담으러 가기')
  expect(router.currentRoute.value.name).toBe('attractions')
  expect(document.querySelector('.plan-form')).toBeNull()
  await input('#keyword', '바다')
  await submit('.keyword-box')
  expect(router.currentRoute.value.query.planId).toBe('7')
  plans.unshift({ planId: 8, title: '다른 여행', places: [] })
  await click('담기')
  expect(document.querySelector('.plan-choice[aria-pressed=true]').textContent).toContain('부산 여행')
  await click('이 계획에 담기')
  expect(plans[1].places).toHaveLength(1)
  await click('계속 담기')
  expect(document.querySelector('#keyword').value).toBe('바다')
  expect(document.querySelector('.plan-picker')).toBeNull()
  document.querySelector('.place-more').click(); await settle()
  await click('여행계획에 담기')
  expect(document.querySelector('.detail-modal')).toBeNull()
  await click('이 계획에 담기')
  expect(document.querySelector('[role=alert]').textContent).toContain('이미')
  document.querySelector('.plan-choice').click(); await settle()
  await click('이 계획에 담기')
  expect(fetch).toHaveBeenCalledWith('/api/plans/8/places', expect.objectContaining({ method: 'POST', body: '{"attractionNo":21}' }))
  document.querySelector('.plan-picker a').click(); await settle()
  expect(router.currentRoute.value.fullPath).toBe('/plans.html?planId=8')
  expect(document.querySelector('#planTitle')).toBeNull()
  expect(document.querySelector('.plan-detail h2').textContent).toBe('다른 여행')
  expect(document.querySelector('.plan-item').textContent).toContain('해운대')
})

it('비로그인 상태에서는 로그인 후 선택을 이어 가고 첫 계획에 함께 저장한다', async () => {
  localStorage.clear()
  await setup('/attractions.html?q=바다')
  await click('담기')
  const { useAuth } = await import('../src/stores/auth')
  const auth = useAuth()
  expect(auth.modal.value).toBe('login')
  auth.setUser(owner); auth.closeAuth(); await settle()
  expect(document.querySelector('#planTitle')).toBeNull()
  await click('새 여행계획 만들기')
  await input('#planTitle', '첫 계획')
  await input('#planStart', '2026-12-10')
  await click('만들고 담기')
  expect(plans).toHaveLength(0)
  await input('#planEnd', '2026-12-10')
  await click('만들고 담기')
  expect(plans[0]).toMatchObject({ title: '첫 계획', attractionNos: [21] })
  expect(document.querySelector('.picker-result').textContent).toContain('첫 계획')
})

it('20곳을 담은 계획을 선택할 수 없고 다른 계획을 만들 수 있다', async () => {
  plans.push({ planId: 4, title: '가득 찬 계획', places: Array(20).fill(place) })
  await setup('/attractions.html?q=바다')
  await click('담기')
  expect(document.querySelector('.plan-picker .plan-choice').disabled).toBe(true)
  expect(document.querySelector('.plan-picker button[type=submit]').disabled).toBe(true)
  await click('새 여행계획 만들기')
  expect(document.querySelector('#planTitle')).toBeTruthy()
})

it('목록에서 항목을 열고 수정하기를 누른 뒤에만 계획과 코스를 바꿀 수 있다', async () => {
  plans.push({ planId: 4, title: '서울', places: [] },
    { planId: 5, title: '부산', startDate: '2026-12-01', endDate: '2026-12-02', places: [{ ...place, attractionNo: 21 }] })
  const router = await setup('/plans.html')
  expect(document.querySelectorAll('.plan-choice')).toHaveLength(2)
  expect(document.querySelector('.plan-section select, #planTitle, .plan-detail')).toBeNull()
  await click('새 여행계획 만들기')
  await input('#planTitle', '만들다 취소')
  await click('취소')
  document.querySelectorAll('.plan-choice')[1].click(); await settle()
  expect(router.currentRoute.value.query.planId).toBe('5')
  expect(document.querySelector('.plan-detail h2').textContent).toBe('부산')
  expect(document.querySelector('#planTitle, .plan-actions')).toBeNull()
  expect(document.querySelector('.plan-item').draggable).toBe(false)
  await click('수정하기')
  expect(document.querySelector('#planTitle').value).toBe('부산')
  await input('#planTitle', '취소할 변경')
  document.querySelector('.plan-actions button:last-child').click(); await settle()
  expect(document.querySelector('.plan-item')).toBeNull()
  await click('취소')
  expect(document.querySelector('.plan-detail h2').textContent).toBe('부산')
  expect(document.querySelector('.plan-item').textContent).toContain('해운대')
  await click('수정하기')
  await input('#planTitle', '부산 여행')
  await click('변경사항 저장')
  expect(document.querySelector('#planTitle')).toBeNull()
  expect(document.querySelector('.plan-detail h2').textContent).toBe('부산 여행')
  await click('여행계획 목록')
  expect(document.querySelectorAll('.plan-choice')[1].textContent).toContain('부산 여행')
  expect(router.currentRoute.value.query.planId).toBeUndefined()
})

it('날짜가 없던 계획도 조회하고 수정할 때 기간을 채울 수 있다', async () => {
  plans.push({ planId: 9, title: '예전 여행', places: [] })
  const router = await setup('/plans.html?planId=9')
  expect(document.querySelector('.plan-detail').textContent).toContain('날짜 미정')
  expect(document.querySelector('#planTitle')).toBeNull()
  await click('수정하기')
  expect(document.querySelector('.plan-form button[type=submit]').disabled).toBe(true)
  await input('#planStart', '2027-01-10')
  await input('#planEnd', '2027-01-10')
  await click('변경사항 저장')
  expect(document.querySelector('.plan-detail').textContent).toContain('2027-01-10 · 당일')
  await router.push('/plans.html')
  await settle()
  expect(document.querySelector('.plan-choice').textContent).toContain('예전 여행')
})

it('선택한 출발지 기준으로 경로를 다시 계산하고 최단 순서 적용 후에도 출발지를 저장한다', async () => {
  const stops = [35.03, 35, 35.1, 35.06].map((latitude, i) => ({
    attractionNo: i + 1, title: '장소' + (i + 1), latitude, longitude: 129,
  }))
  plans.push({ planId: 12, title: '바다 여행', startDate: '2027-03-01', endDate: '2027-03-03', places: stops })
  const order = () => [...document.querySelectorAll('.plan-item strong')].map(el => el.textContent)
  const shortest = () => document.querySelectorAll('.plan-stat strong')[1].textContent
  await setup('/plans.html?planId=12')
  expect(document.querySelector('.plan-start-here')).toBeNull()
  expect(shortest()).toBe('14km')
  await click('수정하기')
  expect(document.querySelectorAll('.plan-start-here')).toHaveLength(3)
  await click('여기서 출발', document.querySelectorAll('.plan-item')[2])
  expect(order()).toEqual(['장소3', '장소1', '장소2', '장소4'])
  expect(document.querySelector('.plan-departure strong').textContent).toBe('장소3')
  expect(shortest()).toBe('11km')
  await click('최단 순서로 바꾸기')
  expect(order()).toEqual(['장소3', '장소4', '장소1', '장소2'])
  await click('변경사항 저장')
  expect(plans[0].attractionNos).toEqual([3, 4, 1, 2])
  await click('여행계획 목록')
  document.querySelector('.plan-choice').click(); await settle()
  expect(order()).toEqual(['장소3', '장소4', '장소1', '장소2'])
})

it('두 장소의 거리가 같아도 출발지를 바꿀 수 있고 취소하면 원래대로 돌아간다', async () => {
  const stops = [{ ...place, attractionNo: 21 }, { ...place, title: '광안리', latitude: 35.1, attractionNo: 22 }]
  plans.push({ planId: 13, title: '부산', startDate: '2027-03-01', endDate: '2027-03-03', places: stops })
  await setup('/plans.html?planId=13')
  await click('수정하기')
  await click('여기서 출발')
  expect(document.querySelector('.plan-departure strong').textContent).toBe('광안리')
  expect(document.querySelector('.plan-optimize')).toBeNull()
  await click('취소')
  expect(document.querySelector('.plan-departure strong').textContent).toBe('해운대')
  expect(fetch.mock.calls.some(([, options]) => options.method === 'PUT')).toBe(false)
  await click('수정하기')
  document.querySelector('[aria-label="해운대 계획에서 빼기"]').click(); await settle()
  expect(document.querySelector('.plan-item strong').textContent).toBe('광안리')
  expect(document.querySelector('.plan-start-here, .plan-departure')).toBeNull()
})

it('내 위치에서 출발을 켜면 내 위치부터 최단 경로를 계산하고, 최단 경로로 보기는 저장 없이 순서만 보여 준다', async () => {
  const stops = [35.03, 35, 35.1, 35.06].map((latitude, i) => ({ attractionNo: i + 1, title: '장소' + (i + 1), latitude, longitude: 129 }))
  plans.push({ planId: 14, title: '바다 여행', startDate: '2027-03-01', endDate: '2027-03-03', places: stops })
  const getCurrentPosition = vi.fn(success => success({ coords: { latitude: 35.12, longitude: 129 } }))
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } })
  try {
    const order = () => [...document.querySelectorAll('.plan-item strong')].map(el => el.textContent)
    const stats = () => [...document.querySelectorAll('.plan-stat strong')].map(el => el.firstChild.textContent.trim())
    await setup('/plans.html?planId=14')
    expect(stats().slice(0, 2)).toEqual(['19km', '14km'])
    expect(getCurrentPosition).not.toHaveBeenCalled() // 버튼을 누르기 전에는 위치를 묻지 않는다
    await click('내 위치에서 출발')
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    expect(document.querySelector('.plan-locate').getAttribute('aria-pressed')).toBe('true')
    // 지금 순서: 내 위치(35.12) → 장소1 → 2 → 3 → 4 / 최단: 내 위치 → 장소3 → 4 → 1 → 2
    expect(stats().slice(0, 2)).toEqual(['29km', '13km'])
    expect(document.querySelector('.plan-departure strong').textContent).toBe('내 위치')
    expect(document.querySelector('.plan-departure small').textContent).toBe('지금 순서의 첫 장소 장소1까지 10km')
    expect(document.querySelector('.plan-item .place-addr').textContent).toBe('내 위치에서 10km')
    expect(document.querySelector('.plan-summary [role="status"]').textContent).toBe('내 위치에서 출발하는 최단 경로예요. 첫 장소는 장소3(2.2km)예요.')
    // 최단 경로로 보기: 방문 순서·출발지 안내만 바뀌고 서버에는 저장하지 않는다
    await click('최단 경로로 보기')
    expect(order()).toEqual(['장소3', '장소4', '장소1', '장소2'])
    expect(document.querySelector('.plan-departure small').textContent).toBe('최단 경로의 첫 장소 장소3까지 2.2km')
    expect(document.querySelector('.plan-item .place-addr').textContent).toBe('내 위치에서 2.2km')
    expect(document.querySelector('.list-card-head .plan-hint').textContent).toBe('최단 경로로 보는 중')
    expect(fetch.mock.calls.some(([, options]) => options.method === 'PUT')).toBe(false)
    await click('원래 순서로 보기')
    expect(order()).toEqual(['장소1', '장소2', '장소3', '장소4'])
    await click('최단 경로로 보기')
    await click('수정하기') // 수정하기를 누르면 저장된 순서로 돌아가고, 최단 순서로 바꾸기로 적용한다
    expect(order()).toEqual(['장소1', '장소2', '장소3', '장소4'])
    await click('최단 순서로 바꾸기')
    expect(order()).toEqual(['장소3', '장소4', '장소1', '장소2'])
    expect(stats().slice(0, 2)).toEqual(['13km', '13km'])
    await click('변경사항 저장')
    expect(plans.at(-1).attractionNos).toEqual([3, 4, 1, 2]) // 내 위치는 저장하지 않는다
    await click('내 위치에서 출발')
    expect(document.querySelector('.plan-locate').getAttribute('aria-pressed')).toBe('false')
    expect(document.querySelector('.plan-departure strong').textContent).toBe('장소3')
    expect(stats().slice(0, 2)).toEqual(['11km', '11km'])
  } finally { delete navigator.geolocation }
})

it('위치 권한을 거부하면 안내하고 지금 출발지로 계산한다', async () => {
  plans.push({ planId: 15, title: '부산', startDate: '2027-03-01', endDate: '2027-03-03', places: [{ ...place, attractionNo: 21 }, { ...place, title: '광안리', latitude: 35.1, attractionNo: 22 }] })
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition: (success, fail) => fail({ code: 1 }) } })
  try {
    await setup('/plans.html?planId=15')
    await click('내 위치에서 출발')
    expect(document.querySelector('.plan-locate').getAttribute('aria-pressed')).toBe('false')
    expect(document.querySelector('.plan-summary [role="status"]').textContent).toBe('위치 권한을 허용해야 내 위치에서 출발할 수 있어요.')
    expect(document.querySelector('.plan-departure strong').textContent).toBe('해운대')
  } finally { delete navigator.geolocation }
})

it('뒤로 가기는 수정 → 상세 → 목록 → 이전 페이지 순서로 돌아가고, 쓰던 새 계획은 초안으로 남는다', async () => {
  plans.push({ planId: 5, title: '부산', startDate: '2026-12-01', endDate: '2026-12-02', places: [] })
  const router = await setup('/attractions.html', createWebHistory())
  const url = () => router.currentRoute.value.fullPath
  const back = async () => { router.back(); await new Promise(resolve => setTimeout(resolve, 60)); await settle() }
  await router.push('/plans.html'); await settle()

  document.querySelector('.plan-choice').click(); await settle(); await settle()
  await click('수정하기'); await settle()
  expect(url()).toBe('/plans.html?planId=5&edit=1')
  await back()
  expect(url()).toBe('/plans.html?planId=5')
  expect(document.querySelector('.plan-detail h2').textContent).toBe('부산')
  await back()
  expect(url()).toBe('/plans.html')
  expect(document.querySelectorAll('.plan-choice')).toHaveLength(1)

  await click('새 여행계획 만들기'); await settle()
  expect(url()).toBe('/plans.html?new=1')
  await input('#planTitle', '쓰던 계획')
  await back()
  expect(url()).toBe('/plans.html')
  expect(document.querySelector('#planTitle')).toBeNull()
  await click('새 여행계획 만들기'); await settle()
  expect(document.querySelector('#planTitle').value).toBe('쓰던 계획')
  await click('취소'); await new Promise(resolve => setTimeout(resolve, 60))
  expect(url()).toBe('/plans.html')
  await back()
  expect(url()).toBe('/attractions.html')
})

it('방문 순서의 상세를 누르면 지역별 관광지와 같은 상세 창이 뜬다', async () => {
  plans.push({ planId: 7, title: '부산 여행', places: [{ ...place, attractionNo: 21, addr1: '부산 해운대구' }] })
  await setup('/plans.html?planId=7')
  document.querySelector('.plan-item .plan-more').click(); await settle()
  const detail = document.querySelector('.detail-modal')
  expect(detail.querySelector('.modal-title').textContent).toBe('해운대')
  expect(detail.querySelector('.detail-addr').textContent).toContain('부산 해운대구')
  expect(detail.querySelector('a[href^="https://map.kakao.com/link/to/"]').textContent).toBe('길찾기')
  expect(fetch).toHaveBeenCalledWith('/api/attractions/21', expect.anything())
  // 상세를 눌러도 AI 추천 기준이나 편집 상태는 바뀌지 않는다.
  expect(document.querySelector('.plan-form')).toBeNull()
  await click('여행계획에 담기')
  expect(document.querySelector('.detail-modal')).toBeNull()
  expect(document.querySelector('.plan-picker .plan-choice').textContent).toContain('부산 여행')
})
