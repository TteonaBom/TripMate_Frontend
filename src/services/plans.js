import { request } from './api'

export const PLAN_LIMIT = 20
export const emptyFields = () => ({ title: '', startDate: '', endDate: '', budget: '', memo: '' })

export function planPayload(fields, attractionNos) {
  const title = fields.title.trim()
  const startDate = fields.startDate || null
  const endDate = fields.endDate || null
  const budget = fields.budget === '' ? null : Number(fields.budget)
  if (!title) throw new Error('계획 이름을 입력해 주세요.')
  if (startDate && endDate && endDate < startDate) throw new Error('여행 종료일이 시작일보다 빠릅니다.')
  if (budget !== null && (!Number.isInteger(budget) || budget < 0 || budget > 1000000000)) {
    throw new Error('예상 경비는 0원부터 10억 원까지 입력해 주세요.')
  }
  return { title, startDate, endDate, budget, memo: fields.memo, attractionNos }
}

export const listPlans = () => request('api/plans')
export const createPlan = json => request('api/plans', { method: 'POST', json })
export const appendPlace = (planId, attractionNo) => request('api/plans/' + planId + '/places', {
  method: 'POST', json: { attractionNo },
})
