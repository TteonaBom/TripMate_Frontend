import { effectScope } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { jsonResponse, settle } from './helpers'
let scope
beforeEach(() => { vi.resetModules(); localStorage.clear(); scope = effectScope(); vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([]))) })
afterEach(() => { scope.stop(); vi.unstubAllGlobals() })
const dates = { startDate: '2026-12-10', endDate: '2026-12-10' }
const place = no => ({ no, title: '관광지 ' + no, lat: 35 + no * 0.01, lng: 129 })
async function setup() { const { useTripPlan } = await import('../src/composables/useTripPlan'); return scope.run(useTripPlan) }
it('기존 초안을 복원하고 방문 순서와 삭제를 다시 저장한다', async () => {
  localStorage.setItem('tripPlanDraft', JSON.stringify({ title: '기존 계획', items: [place(1), place(2), place(3)], dirty: true }))
  const plan = await setup()
  expect(plan.editing.value).toBe(false)
  plan.beginEditing()
  expect(plan.state.title).toBe('기존 계획')
  plan.move(2, 0)
  expect(plan.plannedNos.value).toEqual([3, 1, 2])
  plan.remove(1)
  expect(JSON.parse(localStorage.getItem('tripPlanDraft')).items.map(item => item.no)).toEqual([3, 2])
})
it('초안은 20곳까지만 복원하고 좌표가 누락된 장소가 있으면 경로 계산을 숨긴다', async () => {
  const items = Array.from({ length: 21 }, (_, i) => place(i + 1))
  items[0].lat = null
  localStorage.setItem('tripPlanDraft', JSON.stringify({ title: '계획', items, dirty: true }))
  const plan = await setup()
  expect(plan.editing.value).toBe(false)
  plan.beginEditing()
  expect(plan.state.items).toHaveLength(20)
  expect(plan.routable.value).toBe(false)
  plan.remove(1)
  expect(plan.routable.value).toBe(true)
})
it('비로그인 저장은 로그인 창을 열고 잘못된 기간은 전송하지 않는다', async () => {
  const plan = await setup()
  expect(plan.editing.value).toBe(false)
  plan.beginEditing()
  await plan.savePlan()
  const { useAuth } = await import('../src/stores/auth')
  expect(useAuth().modal.value).toBe('login')
  useAuth().setUser({ userId: 'owner', name: '여행자' }); await settle()
  plan.state.title = '여행'
  await plan.savePlan()
  expect(plan.message.value).toContain('모두 선택')
  plan.state.startDate = '2026-12-10'
  await plan.savePlan()
  expect(plan.message.value).toContain('모두 선택')
  plan.state.endDate = '2026-12-09'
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
  expect(plan.editing.value).toBe(false)
  plan.beginEditing()
  Object.assign(plan.state, dates)
  plan.state.title = '부산 여행'; plan.state.budget = 300000; plan.state.items = [place(2)]
  await plan.savePlan()
  const [, options] = fetch.mock.calls.find(([, options]) => options.method === 'POST')
  expect(JSON.parse(options.body)).toEqual({ title: '부산 여행', ...dates, budget: 300000, memo: '', attractionNos: [2] })
  expect(plan.state.planId).toBe(7); expect(plan.state.dirty).toBe(false)
  const { useAuth } = await import('../src/stores/auth')
  useAuth().setUser(null); await settle()
  expect(plan.state.planId).toBeNull(); expect(plan.state.items).toEqual([])
})
it('메모 수정은 다른 화면에서 담은 관광지를 보존하고 마지막 장소 제거는 빈 배열로 저장한다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'owner', name: '여행자' }))
  const detail = { ...dates, planId: 7, title: '부산', places: [{ attractionNo: 1, title: '바다', latitude: 35, longitude: 129 }] }
  const updates = []
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    if (url === '/api/plans') return jsonResponse([{ planId: 7, title: '부산', placeCount: detail.places.length }])
    if (options.method === 'PUT') {
      const data = JSON.parse(options.body)
      updates.push(data)
      if (data.attractionNos) detail.places = []
    }
    return jsonResponse(detail)
  }))
  const plan = await setup()
  expect(plan.editing.value).toBe(false)
  await settle()
  await plan.selectPlan(7)
  plan.beginEditing()
  plan.state.memo = '기차'
  await plan.savePlan()
  expect(updates[0]).not.toHaveProperty('attractionNos')
  plan.beginEditing()
  plan.remove(1)
  await plan.savePlan()
  expect(updates[1].attractionNos).toEqual([])
})
it('서버 저장 중 로그아웃하면 늦게 도착한 응답이 계획을 복원하지 않는다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'owner', name: '여행자' }))
  let resolveSave
  vi.stubGlobal('fetch', vi.fn((_, options) => options.method === 'POST' ? new Promise(resolve => { resolveSave = resolve }) : Promise.resolve(jsonResponse([]))))
  const plan = await setup()
  expect(plan.editing.value).toBe(false)
  plan.beginEditing()
  Object.assign(plan.state, dates, { title: '여행' })
  const pending = plan.savePlan()
  const { useAuth } = await import('../src/stores/auth')
  useAuth().setUser(null); await settle()
  resolveSave(jsonResponse({ planId: 99, title: '여행', places: [] }))
  await pending
  expect(plan.state.planId).toBeNull()
})
