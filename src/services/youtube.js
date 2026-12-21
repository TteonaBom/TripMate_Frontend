import { request } from './api'
import { PLAN_LIMIT, createPlan, planPayload } from './plans'

/** 유튜브 추천 코스 API (백엔드 /api/youtube-courses) */
export const listCourses = (page = 1, size = 12) => request(`api/youtube-courses?page=${page}&size=${size}`)
export const getCourse = courseId => request('api/youtube-courses/' + encodeURIComponent(courseId))
export const collectCourse = url => request('api/youtube-courses', { method: 'POST', json: { url } })

export const SOURCE_LABELS = { DESCRIPTION: '설명란', COMMENT: '댓글', AI: 'AI 분석', NONE: '장소 없음' }
export const MATCH_LABELS = { EXACT: '관광지 일치', SIMILAR: '비슷한 관광지', NONE: '관광지 없음' }

/** 83 → "1:23", 3723 → "1:02:03" */
export function formatTime(seconds) {
  if (seconds == null) return ''
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = String(seconds % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** 개인정보 보호 모드(youtube-nocookie) 퍼가기 주소. start 초부터 재생 */
export function embedUrl(videoId, start) {
  const query = start == null ? '' : `?start=${start}&autoplay=1`
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}${query}`
}

/** 관광지와 연결된 장소만, 같은 관광지는 한 번만, 지도에 찍을 수 있는 것만 방문 순서대로 */
export function coursePoints(course) {
  const seen = new Set()
  const points = []
  for (const place of course?.places || []) {
    const a = place.attraction
    if (!a || seen.has(a.no)) continue
    const lat = Number(a.latitude), lng = Number(a.longitude)
    if (!lat || !lng) continue
    seen.add(a.no)
    points.push({ no: a.no, title: a.title, addr: a.addr1 || '', type: String(a.contentTypeId ?? ''), image: a.firstImage1 || '', lat, lng })
  }
  return points
}

/** 여행계획에 담을 관광지 번호: 연결된 관광지만, 같은 관광지는 한 번만, 방문 순서대로 최대 PLAN_LIMIT 곳 */
export function planAttractionNos(course) {
  const nos = []
  for (const place of course?.places || []) {
    const no = place.attraction?.no
    if (no != null && !nos.includes(no)) nos.push(no)
  }
  return nos.slice(0, PLAN_LIMIT)
}

/** 코스의 관광지로 새 여행계획을 만든다. (여행계획 API 규칙: 이름·기간 필수는 planPayload 가 확인) */
export const createPlanFromCourse = (course, fields) => createPlan(planPayload(fields, planAttractionNos(course)))
