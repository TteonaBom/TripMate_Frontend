import { expect, it } from 'vitest'
import { haversine, mergeSort, nearestFirst, solveRoute } from '../src/utils/algorithms'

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
