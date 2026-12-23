import { request } from './api'
import { PLAN_LIMIT, emptyFields } from './plans'
import { load, save } from '../utils/storage'

/** 유튜브·예능 추천 코스 API (백엔드 /api/youtube-courses, /api/youtube-channels) */
export const CATEGORIES = { YOUTUBER: '여행 유튜버', VARIETY: '예능' }
export const PAGE_SIZE = 12
const query = params => Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  .map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')

export const listCourses = (category, { channelId, page = 1, size = PAGE_SIZE } = {}) =>
  request('api/youtube-courses?' + query({ category, channelId, page, size }))
/** 탭 안의 채널 거르기 버튼: 코스가 있는 채널과 코스 수 */
export const listCourseChannels = category => request('api/youtube-courses/channels?' + query({ category }))
/** 관리자: 코스 삭제 (목록에서 빠지고 채널 일괄 수집에서도 다시 넣지 않는다) */
export const deleteCourse = courseId => request('api/youtube-courses/' + courseId, { method: 'DELETE' })
export const collectCourse = (url, category) => request('api/youtube-courses', { method: 'POST', json: { url, category } })

/** 관리자: 수집할 채널 등록·삭제·일괄 수집 */
export const listChannels = () => request('api/youtube-channels')
export const registerChannel = (channel, category) => request('api/youtube-channels', { method: 'POST', json: { channel, category } })
export const deleteChannel = channelId => request('api/youtube-channels/' + encodeURIComponent(channelId), { method: 'DELETE' })
export const collectChannel = (channelId, { max = 20, refresh = false } = {}) =>
  request(`api/youtube-channels/${encodeURIComponent(channelId)}/collect?` + query({ max, refresh }), { method: 'POST' })

/** 일괄 수집 결과를 한 줄로 */
export function collectSummary(result) {
  const parts = [`새 영상 ${result.checked}개 중 ${result.saved}개 코스 저장`]
  if (result.alreadyCollected) parts.push(`이미 확인 ${result.alreadyCollected}개`)
  if (result.overseas) parts.push(`해외 여행 ${result.overseas}개`)
  if (result.skipped) parts.push(`장소 부족 ${result.skipped}개`)
  if (result.failed) parts.push(`실패 ${result.failed}개`)
  return result.title + ': ' + parts.join(', ') + (result.stoppedReason ? ` (중단: ${result.stoppedReason})` : '')
}

/** 카드의 "출처: 곽튜브 · EP.12". 회차를 모르면 출처만 */
export const courseSource = course => [course.channelTitle || CATEGORIES[course.category], course.episode].filter(Boolean).join(' · ')

/** 코스 장소 → 여행계획 초안 항목. 관광지와 연결된 장소만, 같은 관광지는 한 번만, 방문 순서대로 */
export function planItems(places) {
  const items = []
  for (const place of places || []) {
    const a = place.attraction
    if (!a || items.some(item => item.no === a.no)) continue
    items.push({ no: a.no, title: a.title, addr: a.addr1 || '', type: String(a.contentTypeId ?? ''), image: a.firstImage1 || '', lat: Number(a.latitude), lng: Number(a.longitude) })
  }
  return items
}

/** 지금 사용자가 쓰던 "저장하지 않은 새 계획" 초안. 없거나 다른 회원의 초안이면 null */
export function newPlanDraft(userId = null) {
  const draft = load('tripPlanDraft', {})
  const mine = !draft.owner || draft.owner === userId
  if (!mine || !draft.dirty || draft.planId || !Array.isArray(draft.items)) return null
  return draft.items.length || draft.title || draft.startDate || draft.endDate || draft.memo ? draft : null
}

/**
 * 장소를 "내 여행 계획" 페이지의 새 계획 초안(localStorage tripPlanDraft)에 담는다. 비회원도 담을 수 있다. (기획서 2-2 ④)
 * - 여행 이름은 비워 두고 사용자가 직접 정하게 한다.
 * - 쓰던 새 계획 초안이 있으면 이어서 담는다. fresh 면 그 초안을 버리고 빈 계획에서 시작한다.
 *   (이미 담긴 관광지는 건너뜀, 최대 PLAN_LIMIT 곳)
 * - 저장한 계획을 수정하던 중이면 그 수정 내용이 사라지므로 먼저 묻는다. 취소하면 null.
 * @returns {{ added: number, duplicate: number, overflow: number } | null}
 */
export function addToPlanDraft(items, { userId = null, fresh = false } = {}, confirm = window.confirm.bind(window)) {
  const draft = load('tripPlanDraft', {})
  const mine = !draft.owner || draft.owner === userId
  if (mine && draft.dirty && draft.planId && !confirm('수정 중인 여행계획이 있어요. 새 여행계획에 담을까요? (수정하던 내용은 사라져요)')) return null
  const base = (!fresh && newPlanDraft(userId)) || { ...emptyFields(), items: [] }
  const existing = base.items.filter(item => item?.no)
  const additions = items.filter(item => !existing.some(old => old.no === item.no))
  const added = additions.slice(0, Math.max(0, PLAN_LIMIT - existing.length))
  save('tripPlanDraft', {
    ...base, planId: null, savedOrder: null, items: [...existing, ...added], dirty: true,
  })
  return { added: added.length, duplicate: items.length - additions.length, overflow: additions.length - added.length }
}
