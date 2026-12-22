import { expect, it } from 'vitest'
import { haversine, mergeSort, nearestFirst, solveRoute, solveRouteFrom } from '../src/utils/algorithms'

it('거리 계산과 가까운 순 정렬을 유지한다', () => {
  const origin = { lat: 37, lng: 127 }
  expect(haversine(origin, origin)).toBe(0)
  expect(nearestFirst([{ lat: 38, lng: 127 }, origin, { lat: 37.1, lng: 127 }], origin).map(item => item.index)).toEqual([1, 2, 0])
})
it('동일 조회수 게시글의 기존 최신순을 유지한다', () => {
  const posts = [{ no: 3, hits: 2 }, { no: 2, hits: 5 }, { no: 1, hits: 2 }]
  expect(mergeSort(posts, (a, b) => b.hits - a.hits).map(p => p.no)).toEqual([2, 3, 1])
  expect(posts.map(p => p.no)).toEqual([3, 2, 1])
})
it('정확한 최단 경로가 모든 순열의 최소 거리와 일치한다', () => {
  const points = [{ lat: 37, lng: 127 }, { lat: 35, lng: 129 }, { lat: 36, lng: 128 }, { lat: 37.5, lng: 126.9 }, { lat: 35.4, lng: 127.1 }]
  const permutations = items => items.length ? items.flatMap((item, i) => permutations(items.filter((_, j) => i !== j)).map(tail => [item, ...tail])) : [[]]
  const distance = order => order.reduce((sum, node, i) => sum + (i ? haversine(points[order[i - 1]], points[node]) : 0), 0)
  const result = solveRoute(points)
  expect(result.order[0]).toBe(0)
  expect(result.distance).toBeCloseTo(Math.min(...permutations([1, 2, 3, 4]).map(order => distance([0, ...order]))), 8)
  expect(result.method).toBe('bitmask-dp')
})
it('13곳 이상에서도 모든 장소를 한 번씩 방문하고 출발지를 보존한다', () => {
  const points = Array.from({ length: 20 }, (_, i) => ({ lat: 35 + i * 0.02, lng: 127 + (i % 3) * 0.03 }))
  const result = solveRoute(points, 2)
  expect(result.method).toBe('nearest-neighbor+2opt')
  expect(result.order[0]).toBe(2)
  expect(new Set(result.order).size).toBe(20)
  expect(Number.isFinite(result.distance)).toBe(true)
})
it('내 위치에서 출발하면 첫 장소까지 함께 골라 모든 순서 중 가장 짧은 경로를 찾는다', () => {
  // 부산역에서 해운대·흰여울·몽실종가돼지국밥·부전돼지국밥: 가장 가까운 몽실부터 가면 33.7km, 흰여울부터 가면 31.7km
  const me = { lat: 35.1151, lng: 129.0415 }
  const points = [{ lat: 35.1591, lng: 129.1603 }, { lat: 35.0773, lng: 129.0464 }, { lat: 35.1002, lng: 129.0174 }, { lat: 35.1642, lng: 128.9839 }]
  const permutations = items => items.length ? items.flatMap((item, i) => permutations(items.filter((_, j) => i !== j)).map(tail => [item, ...tail])) : [[]]
  const length = order => order.reduce((sum, node, i) => sum + haversine(i ? points[order[i - 1]] : me, points[node]), 0)
  const result = solveRouteFrom(me, points)
  expect(result.order).toEqual([1, 2, 3, 0])
  expect(nearestFirst(points, me, 1)[0].index).toBe(2) // 가장 가까운 곳이 첫 장소는 아니다
  expect(result.distance).toBeCloseTo(Math.min(...permutations([0, 1, 2, 3]).map(length)), 8)
  expect(result.toFirst).toBeCloseTo(haversine(me, points[1]), 8)
  expect(solveRouteFrom(me, [points[1]])).toMatchObject({ order: [0], distance: haversine(me, points[1]) })
  expect(solveRouteFrom(me, [])).toMatchObject({ order: [], distance: 0 })
  // 장소 12곳 + 내 위치까지는 정확히 계산한다
  const twelve = Array.from({ length: 12 }, (_, i) => ({ lat: 35 + (i % 4) * 0.05, lng: 129 + Math.floor(i / 4) * 0.05 }))
  expect(solveRouteFrom(me, twelve).method).toBe('bitmask-dp')
  expect(solveRouteFrom(me, [...twelve, me]).method).toBe('nearest-neighbor+2opt')
})
