import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { cleanup, click, jsonResponse, mount, settle } from './helpers'
import DartMap from '../src/components/game/DartMap.vue'
import { dartPose, THROW_MS } from '../src/components/game/dartMotion'
import RegionGames from '../src/components/game/RegionGames.vue'
import { connectMap, groupRegions } from '../src/composables/useRegionGame'
import atlas from '../src/data/game-map.json'

const rows = [
  { sidoCode: 1, sidoName: '서울', gugunCode: 4, gugunName: '강서구' },
  { sidoCode: 6, sidoName: '부산', gugunCode: 1, gugunName: '강서구' },
  { sidoCode: 6, sidoName: '부산', gugunCode: 9, gugunName: '해운대구' },
  { sidoCode: 8, sidoName: '세종특별자치시', gugunCode: 1, gugunName: '세종특별자치시' },
]
const query = selector => document.querySelector(selector)
const game = () => query('.region-game')
const primary = () => query('.region-game .primary-action')
const launch = mode => document.querySelectorAll('.game-options button')[mode === 'dart' ? 0 : 1]
let router

beforeEach(async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(rows)))
  router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: {} }, { path: '/attractions.html', name: 'attractions', component: {} },
  ] })
  await router.push('/')
  await mount(RegionGames, { plugins: [router] })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

async function open(mode) {
  launch(mode).focus()
  launch(mode).click()
  await vi.waitFor(() => expect(primary()).toBeTruthy())
}

it('시도별로 묶고 같은 시군구의 중복을 제거하며 지역 이름을 같은 시도 안에서만 대조한다', () => {
  const groups = groupRegions([...rows, rows[2]])
  expect(groups.map(g => g.districts.length)).toEqual([1, 2, 1])
  expect(connectMap(groups, atlas)).toBe(true)
  expect(groups[0].districts[0].shape).not.toBe(groups[1].districts[0].shape)
  expect(groups[1].districts[1].shape).toBe(atlas[6].districts[16])
  expect(Object.keys(atlas)).toHaveLength(17)
  expect(Object.values(atlas).flatMap(p => Object.values(p.districts))).toHaveLength(229)
})

it('다트는 지도 정면에서 출발하고 가까운 섬과 먼 지역 모두 지나치지 않고 꽂힌다', () => {
  for (const target of [[190, 456], [350, 80]]) {
    const idle = dartPose(0, target)
    expect(idle.angle).toBe(0)
    const flight = Array.from({ length: Math.ceil(THROW_MS / 16) }, (_, i) => dartPose(i * 16, target))
      .filter(p => p.flight > 0 && p.flight < 1)
    expect(flight.length).toBeGreaterThan(1)
    for (const frame of flight) {
      expect(Math.sign(frame.angle)).toBe(Math.sign(target[0] - idle.x))
      expect(frame.y).toBeGreaterThan(target[1])
    }
    const impact = dartPose(THROW_MS, target)
    expect([impact.x, impact.y]).toEqual(target)
    expect(impact.kick).toBeCloseTo(0)
  }
})

it('전국과 시도별 지도에 229개 시군구 이름을 누락 없이 표시한다', async () => {
  const provinces = Object.entries(atlas).map(([code, shape]) => ({
    code: Number(code), shape,
    districts: Object.entries(shape.districts).map(([id, d]) => ({ code: Number(id), name: d.name, shape: d })),
  }))
  const national = await mount(DartMap, { props: { atlas, options: provinces } })
  expect(national.querySelectorAll('text')).toHaveLength(provinces.length)
  for (const province of provinces) {
    const map = await mount(DartMap, { props: { atlas, options: province.districts, province } })
    expect([...map.querySelectorAll('text')].map(t => t.textContent)).toEqual(province.districts.map(d => d.name))
  }
})

it.each(['dart', 'roulette'])('%s 추첨과 재추첨은 한 번 받은 후보를 사용하고 실제 응답 코드로 검색한다', async mode => {
  await open(mode)
  const random = vi.spyOn(Math, 'random').mockReturnValue(.6)
  expect(game().textContent).toContain('3개 시도')
  primary().click(); await settle()
  expect(game().textContent).toContain('부산광역시에서')
  expect(game().textContent).toContain('2개 시군구')
  primary().click(); await settle()
  expect(query('.instructions h2').textContent).toContain('해운대구')
  expect(query(mode === 'dart' ? '.result-label' : '.tick').textContent).toBe('해운대구')
  expect(random).toHaveBeenCalledTimes(2)
  await click('시군구 다시 뽑기')
  expect(game().textContent).toContain('부산광역시에서')
  random.mockReturnValue(.1)
  primary().click(); await settle()
  expect(query('.instructions h2').textContent).toContain('강서구')
  await click('전국 다시 뽑기')
  expect(game().textContent).toContain('3개 시도')
  random.mockReturnValue(.6)
  primary().click(); await settle()
  primary().click(); await settle()
  await click('계획짜러 가기')
  expect(game()).toBeNull()
  expect(router.currentRoute.value.fullPath).toBe('/attractions.html?area=6&sigungu=9')
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(String(fetch.mock.calls[0][0])).toMatch(/api\/attractions\/game-regions$/)
})

it.each(['dart', 'roulette'])('%s 세종은 1회로 확정하고 시군구 재추첨을 숨긴다', async mode => {
  await open(mode)
  const random = vi.spyOn(Math, 'random').mockReturnValue(.95)
  primary().click(); await settle()
  expect(random).toHaveBeenCalledTimes(1)
  expect(query('.instructions h2').textContent).toBe('세종특별자치시')
  expect(game().textContent).not.toContain('시군구 다시 뽑기')
  if (mode === 'roulette') {
    expect(document.querySelectorAll('.wheel text')).toHaveLength(3)
    expect(query('.tick').textContent).toBe('세종특별자치시')
  }
  await click('계획짜러 가기')
  expect(router.currentRoute.value.query).toEqual({ area: '8', sigungu: '1' })
})

it('시군구 수에 무관하게 시도별 확률이 같고 한 곳짜리 시도도 시군구 코드를 전달한다', async () => {
  await open('roulette')
  vi.spyOn(Math, 'random').mockReturnValue(.32)
  primary().click(); await settle()
  expect(query('.instructions h2').textContent).toBe('서울특별시강서구')
  await click('계획짜러 가기')
  expect(router.currentRoute.value.query).toEqual({ area: '1', sigungu: '4' })
})

it('네트워크 오류 후 다시 시도할 수 있고 후보가 없으면 관광지로 이동한다', async () => {
  fetch.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(jsonResponse([]))
  await open('roulette')
  expect(game().textContent).toContain('불러오지 못했어요')
  await click('다시 시도')
  expect(game().textContent).toContain('뽑을 수 있는 여행지가 없어요')
  await click('지역별 관광지 보기')
  expect(router.currentRoute.value.fullPath).toBe('/attractions.html')
})

it('지도에 없는 후보를 제외하지 않고 룰렛으로 전환한다', async () => {
  fetch.mockResolvedValueOnce(jsonResponse([...rows, { sidoCode: 70, sidoName: '새 시도', gugunCode: 1, gugunName: '새 지역' }]))
  await open('dart')
  expect(game().textContent).toContain('지도를 표시할 수 없어요')
  await click('룰렛으로 뽑기')
  expect(game().textContent).toContain('4개 시도')
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('진행 중 중복 추첨을 막고 Esc로 닫으면 연출을 취소하고 초점을 복원한다', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 42))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  await open('roulette')
  const random = vi.spyOn(Math, 'random').mockReturnValue(.6)
  primary().click(); primary().click(); await settle()
  expect(random).toHaveBeenCalledTimes(1)
  expect(primary().getAttribute('aria-disabled')).toBe('true')
  primary().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await settle()
  expect(cancelAnimationFrame).toHaveBeenCalledWith(42)
  expect(document.activeElement).toBe(launch('roulette'))
  expect(game()).toBeNull()
  await open('roulette')
  expect(game().textContent).toContain('3개 시도')
  expect(fetch).toHaveBeenCalledTimes(2)
})

it('모달을 닫으면 진행 중인 요청을 취소하고 다음 게임을 새로 시작한다', async () => {
  let complete
  fetch.mockReturnValueOnce(new Promise(resolve => { complete = resolve }))
  launch('dart').click(); await settle()
  query('.close-game').click(); await settle()
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
  await open('roulette')
  complete(jsonResponse([]))
  await settle()
  expect(game().textContent).toContain('3개 시도')
})
