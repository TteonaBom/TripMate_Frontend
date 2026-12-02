import { afterEach, expect, it, vi } from 'vitest'
import { request } from '../src/services/api'
import { jsonResponse } from './helpers'

afterEach(() => vi.unstubAllGlobals())
it('JSON 본문과 세션 쿠키를 기존 API 경로로 보낸다', async () => {
  const fetch = vi.fn().mockResolvedValue(jsonResponse({ userId: 'traveler' }))
  vi.stubGlobal('fetch', fetch)
  await expect(request('api/sessions', { method: 'POST', json: { userId: 'traveler', password: 'password' } })).resolves.toEqual({ userId: 'traveler' })
  expect(fetch).toHaveBeenCalledWith('/api/sessions', expect.objectContaining({ method: 'POST', credentials: 'include', body: '{"userId":"traveler","password":"password"}' }))
})
it('본문 없는 삭제 응답을 처리한다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(null, 204)))
  await expect(request('api/plans/1', { method: 'DELETE' })).resolves.toBeNull()
})
it('서버 오류 메시지와 상태 코드를 보존한다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ message: '로그인이 만료되었습니다.' }, 401)))
  await expect(request('api/members/me')).rejects.toMatchObject({ message: '로그인이 만료되었습니다.', status: 401 })
})
it('네트워크 오류와 취소를 구분한다', async () => {
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError('failed')).mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
  vi.stubGlobal('fetch', fetch)
  await expect(request('api/sidos')).rejects.toThrow('서버에 연결할 수 없습니다.')
  await expect(request('api/sidos')).rejects.toMatchObject({ name: 'AbortError' })
})
