import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, reactive } from 'vue'
import { useCollaboration } from '../src/composables/useCollaboration'
import { EditorState, ChangeSet } from '@codemirror/state'
import { collab, receiveUpdates, sendableUpdates, getSyncedVersion } from '@codemirror/collab'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { encodeParts, incoming } from '../src/services/planMemo'
import { cleanup, click, jsonResponse, mount, settle } from './helpers'
import PlansView from '../src/views/PlansView.vue'
import { useAuth } from '../src/stores/auth'
import PlanInbox from '../src/components/plans/PlanInbox.vue'
import PlanPicker from '../src/components/plans/PlanPicker.vue'

const connections = vi.hoisted(() => [])
vi.mock('../src/components/plans/PlanMap.vue', () => ({ default: { render: () => null } }))
vi.mock('../src/services/planSocket', () => ({
  connectPlans(options) {
    const socket = { ...options, send: vi.fn(), close: vi.fn() }
    connections.push(socket)
    return socket
  },
}))

beforeEach(() => {
  connections.length = 0
  useAuth().setUser({ userId: 'kim', name: '민수' })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  sessionStorage.clear()
  useAuth().setUser(null)
})

it('동시 입력은 확정된 버전 위에 다시 적용하고 중복 없이 두 편집기를 일치시킨다', () => {
  const create = clientID => EditorState.create({ doc:'서울', extensions:collab({clientID}) })
  let a = create('a').update({changes:{from:2,insert:'역'}}).state
  let b = create('b').update({changes:{from:0,insert:'첫날 '}}).state
  function commit(state) {
    const [{changes,clientID}] = sendableUpdates(state)
    const update = incoming({clientId:clientID, length:changes.length, changes:encodeParts(changes)})
    a = receiveUpdates(a,[update]).state
    b = receiveUpdates(b,[update]).state
  }
  commit(a)
  commit(b)
  for (const state of [a,b]) {
    expect(state.doc.toString()).toBe('첫날 서울역')
    expect(getSyncedVersion(state)).toBe(2)
    expect(sendableUpdates(state)).toHaveLength(0)
  }
})

it('줄바꿈, 이모지와 함께 여러 곳을 고친 메모를 같은 위치에 복원한다', () => {
  const original = EditorState.create({ doc:'🚆 서울\n부산' }).doc
  const edits = ChangeSet.of([{from:3,to:5,insert:'대전'}, {from:8,insert:'역'}], original.length)
  const decoded = incoming({clientId:'b',length:original.length,changes:encodeParts(edits)})
  expect(decoded.changes.apply(original).toString()).toBe('🚆 대전\n부산역')
})

it('코스 잠금이 풀려도 선택한 계획을 바꾸거나 관광지를 자동으로 추가하지 않는다', async () => {
  const plans = [1,2].map(planId => ({
    planId, title:'여행'+planId, membershipId:planId+10, role:'MEMBER', versions:{COURSE:0},placeCount:1,
  }))
  const fetch = vi.fn(async (_,opts) => jsonResponse(opts.method === 'POST' ? plans[1] : plans))
  vi.stubGlobal('fetch',fetch)
  await mount(PlanPicker,{ props:{place:{title:'광안리',no:15},preferredId:2} })
  const channel = connections.at(-1)
  const submit = () => document.querySelector('.plan-picker [type=submit]')
  channel.onMessage({type:'LOCK_CHANGED',planId:2,data:[{field:'COURSE',name:'예린'}]})
  await settle()
  expect(submit().disabled).toBe(true)
  expect(document.body.textContent).toContain('예린님이 코스를 수정')
  channel.onMessage({type:'LOCK_CHANGED',planId:2,data:[]})
  await settle()
  expect(submit().disabled).toBe(false)
  expect(document.querySelector('[aria-pressed=true]').textContent).toContain('여행2')
  expect(fetch.mock.calls.every(([,o]) => o.method === 'GET')).toBe(true)
  await click('이 계획에 담기')
  expect(fetch).toHaveBeenCalledWith('/api/plans/2/places',expect.objectContaining({
    method:'POST',body:JSON.stringify({attractionNo:15,membershipId:12,baseVersion:0}),
  }))
})

it('로그인 후 초대로 돌아오면 수락 전까지 요청하지 않고 승인 후에만 계획을 연다',async () => {
  const router = createRouter({history:createMemoryHistory(),routes:[{path:'/plans.html',name:'plans',component:PlanInbox}]})
  await router.push('/plans.html?invitation=1')
  sessionStorage.setItem('tripInvite','one-time-test')
  const invite = {planId:1,status:'OPEN',title:'부산',owner:'예린',expiresAt:Date.now()+60000}
  const previous = { ...invite, requestId: 1, status: 'REJECTED' }
  let items=[previous]
  const fetch=vi.fn(async url=>{
    if (url.endsWith('/preview')) return jsonResponse(invite)
    if (url.endsWith('/responses')) {
      items=[{...invite,requestId:2,status:'PENDING'}, previous]
      return jsonResponse({status:'PENDING'})
    }
    return jsonResponse(items)
  })
  vi.stubGlobal('fetch',fetch)
  await mount(PlanInbox,{plugins:[router]})
  expect(fetch.mock.calls.some(([url])=>url.endsWith('/responses'))).toBe(false)
  await click('수락하고 참여 요청')
  expect(document.body.textContent).toContain('승인 대기 중')
  expect(document.body.textContent).not.toContain('참여 거절됨')
  expect(document.body.textContent).not.toContain('여행계획 열기')
  expect(sessionStorage.getItem('tripInvite')).toBeNull()
  items[0].status='APPROVED'
  connections.at(-1).onMessage({type:'REQUEST_CHANGED'})
  await settle()
  await click('여행계획 열기')
  expect(router.currentRoute.value.query.planId).toBe('1')
})

it('마지막 메모의 저장 확인을 기다리고 연결이 끊기면 편집 상태를 유지한다', async () => {
  const scope = effectScope()
  const reload = vi.fn()
  const state = reactive({ planId: 1, membershipId: 12, memo: '', versions: { MEMO: 0 } })
  try {
    const { live } = scope.run(() => useCollaboration(state, vi.fn(), vi.fn(), reload))
    live.ready = true
    live.memos.main.dirty = true
    const submitted = live.flush()
    await settle()
    expect(reload).not.toHaveBeenCalled()
    live.memos.main.dirty = false
    expect(await submitted).toBe(true)
    expect(reload).toHaveBeenCalledOnce()

    live.memos.main.dirty = true
    const interrupted = live.flush()
    connections.at(-1).onClose(1012)
    expect(await interrupted).toBe(false)
    expect(live.memos.main.dirty).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
  } finally {
    scope.stop()
  }
})

it('계획을 열면 수정하기를 누르지 않아도 공동 메모가 보이고 친구가 쓴 글이 바로 나타난다', async () => {
  const plan = { planId: 7, membershipId: 12, role: 'MEMBER', title: '부산 여행', startDate: '2027-01-15', endDate: '2027-01-17', memo: 'KTX', versions: { TITLE: 0, DATES: 0, BUDGET: 0, COURSE: 0, MEMO: 3 }, places: [] }
  vi.stubGlobal('fetch', vi.fn(async url => jsonResponse(url === '/api/plans/7' ? plan : [])))
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/plans.html', name: 'plans', component: PlansView }, { path: '/a', name: 'attractions', component: { render: () => null } },
  ] })
  await router.push('/plans.html?planId=7')
  await mount(RouterView, { plugins: [router] })
  await settle()
  const memo = () => document.querySelector('.plan-section .cm-content')
  expect(document.querySelector('.plan-form')).toBeNull()
  expect(memo().textContent).toBe('KTX')

  const socket = connections.at(-1)
  socket.onMessage({ type: 'PLAN_SYNC', planId: 7, data: { versions: plan.versions, locks: [] } })
  socket.onMessage({ type: 'MEMO_APPLIED', planId: 7, data: { version: 4, length: 3, clientId: 'friend', changeId: 'x', changes: [{ from: 3, to: 3, insert: ' 예약' }] } })
  await settle()
  expect(memo().textContent).toBe('KTX 예약')

  // 수정 화면으로 바꿔도 같은 편집기가 하나만 있어야 쓰던 내용이 끊기지 않는다.
  const editor = memo()
  await click('수정하기')
  await settle()
  expect(document.querySelector('.plan-form')).toBeTruthy()
  expect(document.querySelectorAll('.cm-content')).toHaveLength(1)
  expect(memo()).toBe(editor)
})
