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
