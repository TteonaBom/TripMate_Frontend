import { request } from './api'

export const PLAN_LIMIT = 20
export const emptyFields = () => ({ title: '', startDate: '', endDate: '', budget: '', memo: '' })
export const planPeriod = ({ startDate, endDate }) => {
  if (!startDate || !endDate) return '날짜 미정'
  return startDate === endDate ? startDate + ' · 당일' : startDate + ' ~ ' + endDate
}

export function planPayload(fields, attractionNos) {
  const title = fields.title.trim()
  const { startDate, endDate } = fields
  const budget = fields.budget === '' ? null : Number(fields.budget)
  if (!title) throw new Error('계획 이름을 입력해 주세요.')
  if (!startDate || !endDate) throw new Error('여행 시작일과 종료일을 모두 선택해 주세요.')
  if (endDate < startDate) throw new Error('여행 종료일이 시작일보다 빠릅니다.')
  if (Date.parse(endDate) - Date.parse(startDate) >= 365 * 86400000) throw new Error('여행 기간은 365일 이내로 입력해 주세요.')
  if (budget !== null && (!Number.isInteger(budget) || budget < 0 || budget > 1000000000)) {
    throw new Error('예상 경비는 0원부터 10억 원까지 입력해 주세요.')
  }
  return { title, startDate, endDate, budget, memo: fields.memo, attractionNos }
}

export const listPlans = () => request('api/plans')
export const createPlan = json => request('api/plans', { method: 'POST', json })
export const appendPlace = (planId, attractionNo, plan) => request('api/plans/' + planId + '/places', {
  method: 'POST', json: { attractionNo, membershipId: plan?.membershipId, baseVersion: plan?.versions?.COURSE },
})
