import { request } from './api'
const cache = new Map()

export async function attractionApi(path, params = {}) {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null))
  const url = path + (query.size ? '?' + query.toString() : '')
  if (!cache.has(url)) {
    const pending = request(url).catch(error => { cache.delete(url); throw error })
    cache.set(url, pending)
  }
  return cache.get(url)
}

/**
 * 검색어 자동완성 (GET /api/attractions/suggest)
 * 키마다 불리므로 캐시하지 않고, signal 로 이전 요청을 취소할 수 있게 request 를 직접 쓴다.
 */
export async function suggestAttractions({ keyword, sido, gugun, type }, signal) {
  const query = new URLSearchParams(Object.entries({ keyword, sido, gugun, type }).filter(([, value]) => value !== '' && value != null))
  const list = await request('api/attractions/suggest?' + query.toString(), { signal })
  return (Array.isArray(list) ? list : []).map(item => ({
    key: item.no,
    label: item.title,
    sub: [item.sidoName, item.gugunName].filter(Boolean).join(' '),
  }))
}
