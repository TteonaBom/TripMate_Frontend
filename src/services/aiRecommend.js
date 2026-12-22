import { request } from './api'

// 기획서 WBS 1.8 AI 추천 (회원 전용)
/** 내 여행 성향: 다녀온 여행(종료일이 지난 계획)에 담긴 장소의 유형 비율과 장소 목록. placeCount 가 0 이면 알 수 없다. */
export const getTaste = () => request('api/ai/taste')
/** 고른 장소 다음으로 갈 곳 3곳. excludeNos 에는 이미 담은 곳과 '다시 추천받기' 전에 본 곳을 넣는다. */
export const recommendNext = (attractionNo, { taste = false, excludeNos = [] } = {}) =>
  request('api/ai/next-places', { method: 'POST', json: { attractionNo, taste, excludeNos } })
/** 추천 결과를 방문 순서 항목 모양으로 바꾼다. (useTripPlan 의 fromServer 와 같은 모양) */
export const toPlanItem = place => ({
  no: Number(place.no), title: place.title, addr: place.addr1 || '', type: String(place.contentTypeId ?? ''),
  image: place.firstImage1 || '', lat: Number(place.latitude), lng: Number(place.longitude),
})
