import { effectScope } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { jsonResponse, settle } from './helpers'
let scope
beforeEach(() => { vi.resetModules(); localStorage.clear(); scope = effectScope(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([]))) })
afterEach(() => { scope.stop(); vi.unstubAllGlobals() })
const place = (no, lat = 35 + no * 0.01) => ({ no, title: '관광지 ' + no, mapy: lat, mapx: 129, contenttypeid: '12', addr1: '부산' })
async function setup() { const { useTripPlan } = await import('../src/composables/useTripPlan'); return scope.run(useTripPlan) }
it('기존 초안을 복원하고 방문 순서와 삭제를 다시 저장한다', async () => {
  localStorage.setItem('tripPlanDraft', JSON.stringify({ title: '기존 계획', items: [{ no: 1, title: '첫 장소', lat: 35, lng: 129 }], dirty: true }))
  const plan = await setup()
  expect(plan.state.title).toBe('기존 계획')
  plan.toggle(place(2)); plan.toggle(place(3)); plan.move(2, 0)
  expect(plan.plannedNos.value).toEqual([3, 1, 2])
  plan.remove(1)
  expect(JSON.parse(localStorage.getItem('tripPlanDraft')).items.map(item => item.no)).toEqual([3, 2])
})
it('위치가 없는 장소와 20곳 초과 추가를 막는다', async () => {
  const plan = await setup()
  plan.toggle(place(99, 0))
  expect(plan.state.items).toHaveLength(0)
  for (let i = 1; i <= 21; i++) plan.toggle(place(i))
  expect(plan.state.items).toHaveLength(20)
  expect(plan.message.value).toContain('최대 20곳')
})
it('비로그인 저장은 로그인 창을 열고 잘못된 기간은 전송하지 않는다', async () => {
  const plan = await setup()
  await plan.savePlan()
  const { useAuth } = await import('../src/stores/auth')
  expect(useAuth().modal.value).toBe('login')
  useAuth().setUser({ userId: 'owner', name: '여행자' }); await settle()
  plan.state.title = '여행'; plan.toggle(place(1)); plan.state.startDate = '2026-12-10'; plan.state.endDate = '2026-12-09'
  await plan.savePlan()
  expect(plan.message.value).toContain('종료일이 시작일보다')
  expect(fetch.mock.calls.every(([, options]) => options.method === 'GET')).toBe(true)
})
it('서버 저장 시 기존 API의 JSON 필드와 순서를 보존한다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'owner', name: '여행자' }))
  const fetch = vi.fn(async (_, options) => options.method === 'POST'
    ? jsonResponse({ planId: 7, title: '부산 여행', places: [{ attractionNo: 2, title: '관광지 2', latitude: 35.02, longitude: 129 }], budget: 300000 })
    : jsonResponse([{ planId: 7, title: '부산 여행', placeCount: 1 }]))
  vi.stubGlobal('fetch', fetch)
  const plan = await setup()
  plan.state.title = '부산 여행'; plan.state.budget = 300000; plan.toggle(place(2))
  await plan.savePlan()
  const [, options] = fetch.mock.calls.find(([, options]) => options.method === 'POST')
  expect(JSON.parse(options.body)).toEqual({ title: '부산 여행', startDate: null, endDate: null, budget: 300000, memo: '', attractionNos: [2] })
  expect(plan.state.planId).toBe(7); expect(plan.state.dirty).toBe(false)
  const { useAuth } = await import('../src/stores/auth')
  useAuth().setUser(null); await settle()
  expect(plan.state.planId).toBeNull(); expect(plan.state.items).toEqual([])
})
it('서버 저장 중 로그아웃하면 늦게 도착한 응답이 계획을 복원하지 않는다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'owner', name: '여행자' }))
  let resolveSave
  vi.stubGlobal('fetch', vi.fn((_, options) => options.method === 'POST' ? new Promise(resolve => { resolveSave = resolve }) : Promise.resolve(jsonResponse([]))))
  const plan = await setup()
  plan.state.title = '여행'; plan.toggle(place(1))
  const pending = plan.savePlan()
  const { useAuth } = await import('../src/stores/auth')
  useAuth().setUser(null); await settle()
  resolveSave(jsonResponse({ planId: 99, title: '여행', places: [] }))
  await pending
  expect(plan.state.planId).toBeNull()
})
