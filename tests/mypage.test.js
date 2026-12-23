import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { h } from 'vue'
import MyPageView from '../src/views/MyPageView.vue'
import AttractionsView from '../src/views/AttractionsView.vue'
import SiteHeader from '../src/components/SiteHeader.vue'
import { useAuth } from '../src/stores/auth'
import { cleanup, click, input, jsonResponse, mount, settle, submit } from './helpers'

vi.mock('../src/components/attractions/AttractionMap.vue', () => ({ default: { render: () => null } }))
vi.mock('../src/components/attractions/AttractionChart.vue', () => ({ default: { render: () => null } }))
vi.mock('../src/services/planSocket', () => ({ connectPlans: () => ({ close: vi.fn() }) }))
const member = { userId: 'guest', name: '여행자', email: 'guest@example.com' }
const place = { no: 21, title: '해운대', contentTypeId: 12, addr1: '부산 해운대구' }
const plan = { planId: 4, title: '부산 여행', placeCount: 0, membershipId: 7, versions: { COURSE: 2 } }
const favorites = '/api/members/me/favorites'
const { setUser, closeAuth, user, modal } = useAuth()
let saved, mine, incoming

beforeEach(() => {
  setUser(member)
  saved = false
  mine = []
  incoming = []
  vi.stubGlobal('fetch', vi.fn(async (url, { method, body }) => {
    if (url === '/api/sidos') return jsonResponse([])
    if (url.startsWith('/api/attractions?')) return jsonResponse({ items: [place], total: 1 })
    if (url === '/api/attractions/21') return jsonResponse(place)
    if (url === '/api/members/me') return jsonResponse({ ...member, ...JSON.parse(body || '{}') })
    if (url === favorites + '/ids') return jsonResponse(saved ? [21] : [])
    if (url === favorites) return jsonResponse(saved ? [place] : [])
    if (url === favorites + '/21') {
      saved = method === 'PUT'
      return jsonResponse(null, 204)
    }
    if (url === '/api/plans') return jsonResponse([plan])
    if (url === '/api/plans/4/places') return jsonResponse(plan, 201)
    if (url === '/api/plan-requests/me') return jsonResponse(mine)
    if (url === '/api/plan-requests/incoming') return jsonResponse(incoming)
    if (url === '/api/plan-requests/me/1') {
      mine[0].status = { ACCEPT: 'PENDING', CANCEL: 'WITHDRAWN', DECLINE: 'DECLINED' }[JSON.parse(body).action]
      return jsonResponse(null, 204)
    }
    if (url === '/api/plans/4/join-requests/2') {
      incoming = []
      return jsonResponse(null, 204)
    }
    throw new Error(url)
  }))
})
afterEach(() => { cleanup(); setUser(null); closeAuth(); vi.unstubAllGlobals() })

async function setup(path) {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/attractions.html', name: 'attractions', component: AttractionsView },
    { path: '/mypage.html', name: 'mypage', component: MyPageView },
    { path: '/plans.html', name: 'plans', component: { render: () => null } },
  ] })
  await router.push(path)
  await mount({ render: () => [h(SiteHeader), h(RouterView)] }, { plugins: [router] })
  return router
}

it('관광지 목록에서 찜하면 상세 창과 마이페이지에서 보이고 계획에 담아도 유지된다', async () => {
  const router = await setup('/attractions.html?q=해운대')
  await click('찜')
  expect(fetch).toHaveBeenCalledWith(favorites + '/21', expect.objectContaining({ method: 'PUT' }))
  document.querySelector('.place-more').click()
  await settle()
  expect(document.querySelector('.detail-modal .favorite-toggle').getAttribute('aria-pressed')).toBe('true')
  document.querySelector('.detail-modal .btn-close').click()
  document.querySelector('.user-link').click()
  await settle()
  expect(router.currentRoute.value.name).toBe('mypage')
  expect(document.querySelector('.saved-place').textContent).toContain('해운대')
  await click('여행계획에 담기')
  await click('이 계획에 담기')
  expect(fetch).toHaveBeenCalledWith('/api/plans/4/places', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ attractionNo: 21, membershipId: 7, baseVersion: 2 }),
  }))
  await click('계속 담기')
  expect(saved).toBe(true)
  document.querySelector('.favorite-toggle').click()
  await settle()
  expect(saved).toBe(false)
  expect(document.body.textContent).toContain('아직 찜한 관광지가 없어요')
})

it('받은 초대와 방장에게 들어온 요청을 구분하고 대기 중에는 취소할 수 있다', async () => {
  const row = { title: '제주', expiresAt: Date.now() + 60000, planId: 4 }
  mine = [{ ...row, requestId: 1, status: 'OPEN', name: '초대자' }]
  incoming = [{ ...row, requestId: 2, status: 'PENDING', name: '신청자' }]
  await setup('/mypage.html?tab=invites')
  expect(document.querySelector('.my-menu small').textContent).toBe('2')
  await click('수락하고 참여 요청')
  expect(document.body.textContent).toContain('방장 승인 대기')
  await click('요청 취소')
  expect(document.body.textContent).toContain('요청 취소함')
  await click('승인')
  expect(fetch).toHaveBeenCalledWith('/api/plans/4/join-requests/2', expect.objectContaining({
    method: 'PATCH', body: '{"action":"APPROVE"}',
  }))
  expect(document.querySelector('.my-menu small')).toBeNull()
})

it('회원정보와 비밀번호는 별도로 저장하고 새 비밀번호 확인 후 입력을 지운다', async () => {
  const router = await setup('/mypage.html?tab=profile')
  await input('#profileName', '새 이름')
  await submit('.account-settings form')
  expect(user.value.name).toBe('새 이름')
  await router.push('/mypage.html?tab=password')
  await settle()
  await input('#currentPassword', 'password1')
  await input('#newPassword', 'password2')
  await input('#confirmPassword', 'password3')
  await submit('.account-settings form')
  expect(document.querySelector('[role=alert]').textContent).toContain('서로 다릅니다')
  expect(fetch.mock.calls.filter(([, opts]) => opts.method === 'PATCH')).toHaveLength(1)
  await input('#confirmPassword', 'password2')
  await submit('.account-settings form')
  expect(fetch).toHaveBeenCalledWith('/api/members/me', expect.objectContaining({
    method: 'PATCH', body: '{"currentPassword":"password1","password":"password2"}',
  }))
  expect(document.querySelector('#newPassword').value).toBe('')
  expect(document.querySelector('#currentPassword').value).toBe('')
})

it('비회원에게는 찜 데이터 대신 로그인 안내를 보여 준다', async () => {
  setUser(null)
  const router = await setup('/mypage.html')
  expect(fetch).not.toHaveBeenCalled()
  await router.push('/attractions.html?q=해운대')
  await settle()
  await click('찜')
  expect(modal.value).toBe('login')
  expect(fetch.mock.calls.some(([url]) => url.includes('favorites'))).toBe(false)
})

it('찜 해제가 실패하면 목록에 남기고 재시도할 수 있다', async () => {
  saved = true
  await setup('/mypage.html')
  fetch.mockResolvedValueOnce(jsonResponse({ message: '잠시 후 다시 시도해 주세요.' }, 503))
  document.querySelector('.favorite-toggle').click()
  await settle()
  expect(document.querySelector('[role=alert]').textContent).toContain('다시 시도')
  expect(document.querySelector('.favorite-toggle').getAttribute('aria-pressed')).toBe('true')
  document.querySelector('.favorite-toggle').click()
  await settle()
  expect(document.querySelector('.favorite-toggle')).toBeNull()
})

it('계정을 전환하면 이전 계정의 늦은 찜 응답은 표시하지 않는다', async () => {
  let complete
  const original = fetch.getMockImplementation()
  fetch.mockImplementation((url, opts) => {
    if (url === favorites && user.value?.id === member.userId) return new Promise(resolve => { complete = resolve })
    return original(url, opts)
  })
  await setup('/mypage.html')
  setUser({ userId: 'another', name: '새 회원' })
  await settle()
  complete(jsonResponse([place]))
  await settle()
  expect(document.body.textContent).toContain('새 회원님의 마이페이지')
  expect(document.querySelector('.saved-place')).toBeNull()
})

it('카카오 계정은 예전 비밀번호 변경 주소로 접근해도 회원정보만 보이고 닉네임만 수정할 수 있다', async () => {
  const original = fetch.getMockImplementation()
  const kakao = { ...member, name: '카카오여행자', email: null, kakaoLogin: true }
  fetch.mockImplementation((url, opts) => url === '/api/members/me'
    ? jsonResponse({ ...kakao, ...JSON.parse(opts.body || '{}') }) : original(url, opts))
  // 카카오 구분이 저장되지 않은 이전 버전 로그인 캐시도 서버 응답을 기준으로 갱신한다.
  const router = await setup('/mypage.html?tab=password')
  await settle()
  expect(router.currentRoute.value.query.tab).toBe('profile')
  expect(document.querySelector('.my-menu').textContent).not.toContain('비밀번호 변경')
  expect(document.querySelector('input[type=password]')).toBeNull()
  expect(document.querySelector('#profileName').value).toBe(kakao.name)
  expect(document.querySelector('#profileEmail').required).toBe(false)
  await input('#profileName', '새 닉네임')
  await submit('.account-settings form')
  expect(fetch).toHaveBeenCalledWith('/api/members/me', expect.objectContaining({
    method: 'PATCH', body: '{"name":"새 닉네임","email":""}',
  }))
  expect(user.value.kakaoLogin).toBe(true)
  expect(document.querySelector('.user-link').textContent).toContain('새 닉네임')
  expect(document.querySelector('.my-menu').textContent).not.toContain('비밀번호 변경')
})

it('카카오 로그인 직후부터 비밀번호 메뉴를 숨기고 일반 계정 전환 시 다시 표시한다', async () => {
  setUser({ ...member, kakaoLogin: true })
  await setup('/mypage.html')
  expect(document.querySelector('.my-menu').textContent).not.toContain('비밀번호 변경')
  setUser({ userId: 'local', name: '일반 회원', kakaoLogin: false })
  await settle()
  expect(document.querySelector('.my-menu').textContent).toContain('비밀번호 변경')
})
