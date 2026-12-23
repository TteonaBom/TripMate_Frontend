import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { cleanup, click, jsonResponse, mount, settle } from './helpers'

vi.mock('../src/components/plans/PlanMap.vue', () => ({ default: { render: () => null } }))

// 기획서 4-4 AI 추천 다음 장소
const haeundae = { no: 21, title: '해운대', lat: 35.1587, lng: 129.1604, addr: '', type: '12', image: '' }
const gwangalli = { no: 22, title: '광안리', lat: 35.1532, lng: 129.1186, addr: '', type: '12', image: '' }
const pick = (no, title, contentTypeName, distanceKm, reason) =>
  ({ no, title, contentTypeId: contentTypeName === '음식점' ? 39 : 12, contentTypeName, distanceKm, reason, latitude: 35.16, longitude: 129.17, addr1: '부산' })
let calls, taste, answers
beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  calls = []
  taste = { planCount: 0, placeCount: 0, types: [], places: [] }
  answers = [
    { baseNo: 21, baseTitle: '해운대', taste: false, ai: true, places: [
      pick(31, '동백섬', '관광지', 1, '바다 산책을 이어 가기 좋아요'), pick(32, '달맞이 국밥', '음식점', 1.3, '걸어서 가는 점심'), pick(33, '해운대 미술관', '관광지', 0.8, null)] },
    { baseNo: 21, baseTitle: '해운대', taste: false, ai: false, places: [pick(34, '청사포', '관광지', 2.5, null)] },
  ]
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const body = options.body && JSON.parse(options.body)
    calls.push({ url, body })
    if (url === '/api/ai/taste') return jsonResponse(taste)
    if (url === '/api/ai/next-places') return jsonResponse(answers.shift() || { baseNo: body.attractionNo, baseTitle: '', taste: body.taste, ai: true, places: [] })
    return jsonResponse({ message: '없음' }, 404)
  }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

async function box(props) {
  const { default: PlanAiNext } = await import('../src/components/plans/PlanAiNext.vue')
  const events = { add: [], login: 0 }
  await mount(PlanAiNext, { props: { items: [haeundae, gwangalli], user: { id: 'tester' }, base: haeundae,
    onAdd: place => events.add.push(place), onLogin: () => events.login++, ...props } })
  await settle()
  return events
}
const nextCalls = () => calls.filter(c => c.url === '/api/ai/next-places')

it('비회원에게는 로그인 안내만 보이고 AI 를 부르지 않는다', async () => {
  const events = await box({ user: null })
  expect(document.querySelector('.plan-ai').textContent).toContain('로그인하면 AI 추천을 받을 수 있어요.')
  await click('로그인')
  expect(events.login).toBe(1)
  expect(calls).toHaveLength(0)
})

it('고른 장소 기준으로 담은 장소를 빼고 3곳을 받아 유형·거리·이유를 보여 주고 담는다', async () => {
  const events = await box({ items: [haeundae, gwangalli, { ...haeundae, no: 33, title: '해운대 미술관' }] })
  expect(nextCalls()[0].body).toEqual({ attractionNo: 21, taste: false, excludeNos: [21, 22, 33] })
  const cards = [...document.querySelectorAll('.plan-ai-card')]
  expect(cards.map(card => card.querySelector('strong').textContent)).toEqual(['동백섬', '달맞이 국밥', '해운대 미술관'])
  expect(cards[1].querySelector('small').textContent).toBe('음식점 · 1.3km')
  expect(cards[0].querySelector('p').textContent).toBe('바다 산책을 이어 가기 좋아요')
  expect(cards[2].querySelector('p')).toBeNull()
  expect(cards[2].querySelector('.plan-ai-add').textContent).toContain('담음')
  expect(document.querySelector('[role=tab]').textContent).toBe('해운대 다음으로')
  expect(document.querySelectorAll('[role=tab]')).toHaveLength(2)
  cards[0].querySelector('.plan-ai-add').click(); await settle()
  expect(events.add.map(p => p.no)).toEqual([31])
})

it('다시 추천받기는 이미 본 곳을 빼고, AI 가 실패하면 가까운 순이라고 알린다', async () => {
  await box()
  await click('다시 추천받기')
  expect(nextCalls()[1].body.excludeNos).toEqual([21, 22, 31, 32, 33])
  expect(document.querySelector('.plan-ai').textContent).toContain('AI 응답을 받지 못해 가까운 곳부터 보여 드려요.')
  expect(document.querySelectorAll('.plan-ai-card')).toHaveLength(1)
})

it('다녀온 여행이 있으면 내 성향 반영 탭에서 다녀온 곳과 함께 추천받는다', async () => {
  taste = { planCount: 2, placeCount: 4, types: [{ contentTypeId: 39, name: '음식점', count: 3, percent: 75 }, { contentTypeId: 12, name: '관광지', count: 1, percent: 25 }],
    places: ['감천문화마을', '초량온당', '돼지국밥집', '해동용궁사'].map((title, no) => ({ no, title, contentTypeName: '관광지' })) }
  await box()
  await click('내 성향 반영')
  expect(nextCalls()[1].body.taste).toBe(true)
  expect(document.querySelector('.plan-ai-taste').textContent).toContain('음식점 75%')
  expect(document.querySelector('.plan-ai-taste').textContent).toContain('다녀온 여행 2개 기준')
  expect(document.querySelector('.plan-ai-taste').textContent).toContain('다녀온 곳: 감천문화마을, 초량온당, 돼지국밥집 외 1곳')
  await click('해운대 다음으로')
  expect(nextCalls()).toHaveLength(2) // 받은 결과는 다시 묻지 않는다.
})

it('다녀온 여행이 없거나 성향 조회에 실패해도 탭을 숨기지 않고 이유를 알린다', async () => {
  await box()
  expect(nextCalls()).toHaveLength(1)
  await click('내 성향 반영')
  expect(document.querySelector('.plan-ai').textContent).toContain('아직 다녀온 여행이 없어요.')
  expect(document.querySelector('.plan-ai-card')).toBeNull()
  expect(nextCalls()).toHaveLength(1)
  cleanup()

  const base = fetch.getMockImplementation()
  let fail = true
  fetch.mockImplementation((url, options) => url === '/api/ai/taste' && fail ? Promise.resolve(jsonResponse({ message: '서버 오류' }, 500)) : base(url, options))
  taste = { planCount: 1, placeCount: 1, types: [{ contentTypeId: 12, name: '관광지', count: 1, percent: 100 }], places: [{ no: 1, title: '첨성대' }] }
  await box()
  await click('내 성향 반영')
  expect(document.querySelector('.plan-ai [role=alert]').textContent).toContain('여행 성향을 불러오지 못했어요. 서버 오류')
  fail = false
  await click('다시 시도'); await settle()
  expect(document.querySelector('.plan-ai-taste').textContent).toContain('관광지 100%')
  expect(nextCalls().at(-1).body.taste).toBe(true)
})

it('위치 정보가 없는 장소는 추천을 요청하지 않는다', async () => {
  await box({ base: { ...haeundae, lat: NaN, lng: NaN } })
  expect(document.querySelector('.plan-ai').textContent).toContain('위치 정보가 없는 장소는 추천할 수 없어요.')
  expect(nextCalls()).toHaveLength(0)
})

it('여행계획 화면: 방문 순서에서 이름을 누르면 기준이 바뀌고, 보기 화면의 + 담기는 계획에 바로 저장한다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'tester', name: '여행자' }))
  const toPlace = p => ({ attractionNo: p.no, title: p.title, latitude: p.lat, longitude: p.lng, contentTypeId: 12 })
  const plan = { planId: 7, title: '부산', startDate: '2026-12-24', endDate: '2026-12-24', places: [toPlace(haeundae), toPlace(gwangalli)] }
  const base = fetch.getMockImplementation()
  fetch.mockImplementation(async (url, options = {}) => {
    if (url === '/api/plans') return jsonResponse([{ ...plan, placeCount: plan.places.length }])
    if (url === '/api/plans/7') return jsonResponse(plan)
    if (url === '/api/plans/7/places') {
      const body = JSON.parse(options.body)
      const after = plan.places.findIndex(p => p.attractionNo === body.afterAttractionNo)
      plan.places = plan.places.toSpliced(after + 1, 0, { attractionNo: body.attractionNo, title: body.attractionNo === 31 ? '동백섬' : '청사포', latitude: 35.15, longitude: 129.15, contentTypeId: 12 })
      calls.push({ url, body })
      return jsonResponse(plan, 201)
    }
    return base(url, options)
  })
  const { default: PlansView } = await import('../src/views/PlansView.vue')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/plans.html', name: 'plans', component: PlansView }, { path: '/a', name: 'attractions', component: PlansView }] })
  await router.push('/plans.html?planId=7')
  await mount(RouterView, { plugins: [router] })
  await settle()
  // 기본 기준은 마지막 장소(광안리). 보기 화면의 + 담기는 계획에 바로 저장한다.
  expect(nextCalls()[0].body.attractionNo).toBe(22)
  expect(document.querySelector('.plan-item.ai-base strong').textContent).toBe('광안리')
  document.querySelector('.plan-ai-add').click(); await settle(); await settle()
  expect(calls.find(c => c.url === '/api/plans/7/places').body).toMatchObject({ attractionNo: 31, afterAttractionNo: 22 })
  expect(document.querySelectorAll('.plan-item')).toHaveLength(3)
  // 담은 장소가 마지막이 되어도 기준(광안리)과 카드는 그대로이고, 담은 카드는 '담음'이 된다.
  expect(document.querySelector('[role=tab]').textContent).toBe('광안리 다음으로')
  expect(document.querySelector('.plan-ai-card .plan-ai-add').textContent).toContain('담음')
  expect(nextCalls()).toHaveLength(1)
  // 방문 순서에서 이름을 누르면 그 장소가 기준이 된다.
  document.querySelectorAll('.plan-pick')[0].click(); await settle(); await settle()
  expect(nextCalls().at(-1).body.attractionNo).toBe(21)
  expect(document.querySelector('[role=tab]').textContent).toBe('해운대 다음으로')
  expect(document.querySelector('.plan-item.ai-base strong').textContent).toBe('해운대')
  expect(document.querySelector('.plan-section').textContent).not.toContain('AI 추천 기준')
  // 고른 장소(해운대)가 중간에 있어도 + 담기는 그 바로 다음에 넣는다.
  document.querySelector('.plan-ai-add').click(); await settle(); await settle()
  expect(calls.filter(c => c.url === '/api/plans/7/places').at(-1).body).toMatchObject({ attractionNo: 34, afterAttractionNo: 21 })
  expect([...document.querySelectorAll('.plan-pick')].map(b => b.textContent)).toEqual(['해운대', '청사포', '광안리', '동백섬'])
})
