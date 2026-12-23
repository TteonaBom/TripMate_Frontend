import { computed, onScopeDispose, reactive, watch } from 'vue'
import { request } from '../services/api'
import { connectPlans } from '../services/planSocket'
import { incoming } from '../services/planMemo'
import { Text } from '@codemirror/state'

const defaults = () => ({
  active: false, ready: false, people: {}, locks: {}, mine: {}, versions: {}, warning: '',
  saving: false, dirty: {}, memoDirty: false, savedMemo: '', memoLength: 0, unsavedMemo: '', notice: 0,
})

export function useCollaboration(state, fromServer, lostAccess, reloadList) {
  const live = reactive({ ...defaults(), send, begin, end, save, course, refresh, mountEditor, flush, retry })
  const waiting = new Map()
  const timers = {}, saving = new Map(), ending = new Set()
  let socket, editor, generation = 0, renewTimer, syncing = false
  const dirty = computed(() => live.memoDirty || live.saving || Object.keys(live.dirty).length > 0 || !!live.unsavedMemo)

  function send(type, payload = {}) {
    return socket?.send({ type, planId: state.planId, membershipId: state.membershipId, ...payload })
  }
  function mountEditor(value) { editor = value }
  function reset() {
    generation++
    clearInterval(renewTimer)
    for (const key of Object.keys(timers)) clearTimeout(timers[key])
    for (const pending of waiting.values()) pending(false)
    waiting.clear()
    saving.clear()
    ending.clear()
    socket?.close()
    socket = editor = null
    syncing = false
    Object.assign(live, defaults())
  }
  function disconnect(code) {
    live.ready = false
    live.mine = {}
    if (Object.keys(live.dirty).length) live.warning = '연결을 복구한 후 다시 저장해 주세요.'
    for (const pending of waiting.values()) pending(false)
    waiting.clear()
    if (code === 1008) lostAccess('로그인 또는 참여 정보가 만료됐어요.')
  }
  watch(() => [state.planId, state.membershipId], () => {
    reset()
    if (!state.planId || !state.membershipId) return
    live.active = true
    live.savedMemo = state.memo
    live.versions = { ...state.versions }
    socket = connectPlans({
      onOpen: () => send('SUBSCRIBE', { version: live.versions.MEMO }),
      onMessage: message,
      onClose: disconnect,
    })
    renewTimer = setInterval(() => {
      for (const [field, lockId] of Object.entries(live.mine)) send('LOCK_RENEW', { field, lockId })
    }, 10000)
  }, { immediate: true })
  function warnUnsaved(event) {
    if (!live.active || !dirty.value) return
    event.preventDefault()
    event.returnValue = ''
  }
  window.addEventListener('beforeunload', warnUnsaved)
  onScopeDispose(() => {
    window.removeEventListener('beforeunload', warnUnsaved)
    reset()
  })

  function problem(error) {
    if (error.status === 404 || error.code === 'MEMBERSHIP_CHANGED') lostAccess('여행계획에 더 이상 참여하고 있지 않아요.')
    else live.warning = error.message
  }

  async function refresh() {
    const token = generation
    try {
      const data = await request('api/plans/' + state.planId)
      if (token !== generation) return
      if (data.membershipId !== state.membershipId) return lostAccess('참여 정보가 변경됐어요. 계획을 다시 열어 주세요.')
      const next = fromServer(data)
      state.role = data.role
      for (const [field, keys] of Object.entries({
        TITLE: ['title'], DATES: ['startDate', 'endDate'], BUDGET: ['budget'], COURSE: ['items', 'savedOrder'],
      })) {
        if (live.dirty[field] || data.versions[field] < live.versions[field]) continue
        if (field === 'COURSE' && data.versions[field] === live.versions[field]) continue
        for (const key of keys) state[key] = next[key]
        live.versions[field] = data.versions[field]
      }
    } catch (e) { if (token === generation) problem(e) }
  }

  function message({ type, data, planId }) {
    if (planId !== state.planId) return
    switch (type) {
      case 'PLAN_SYNC':
        live.ready = true
        live.locks = Object.fromEntries(data.locks.map(lock => [lock.field, lock]))
        refresh()
        break
      case 'PRESENCE_CHANGED': live.people = data; break
      case 'LOCK_CHANGED': live.locks = Object.fromEntries(data.map(lock => [lock.field, lock])); break
      case 'LOCK_GRANTED':
        if (!waiting.has(data.field)) { send('LOCK_RELEASE', data); break }
        live.mine[data.field] = data.lockId
        waiting.get(data.field)(true)
        waiting.delete(data.field)
        break
      case 'LOCK_DENIED':
        delete live.mine[data.field]
        waiting.get(data.field)?.(false)
        waiting.delete(data.field)
        live.warning = data.message
        refresh()
        break
      case 'MEMO_APPLIED': {
        if (data.version <= live.versions.MEMO) break
        if (data.version !== live.versions.MEMO + 1 || data.length !== live.savedMemo.length) {
          send('MEMO_SYNC', { version: live.versions.MEMO })
          break
        }
        live.savedMemo = state.memo = incoming(data).changes.apply(Text.of(live.savedMemo.split('\n'))).toString()
        live.versions.MEMO = data.version
        editor?.apply(data)
        break
      }
      case 'MEMO_SYNC':
        if (data.version < live.versions.MEMO) {
          editor?.resync()
          break
        }
        live.savedMemo = state.memo = data.memo
        live.versions.MEMO = data.version
        editor?.sync(data)
        break
      case 'ERROR':
        if (data.code === 'MEMO_RESYNC') editor?.resync()
        else editor?.recover(data.message)
        break
      case 'PLAN_DELETED': lostAccess('방장이 이 여행계획을 삭제했어요.'); break
      case 'ACCESS_REVOKED': lostAccess('여행계획 참여가 종료됐어요.'); break
      case 'REQUEST_CHANGED': live.notice++; break
      case 'MEMBERS_CHANGED':
      case 'OWNER_CHANGED':
        live.notice++
        refresh()
        break
      case 'FIELD_CHANGED':
      case 'COURSE_CHANGED':
        refresh()
        break
    }
  }

  function begin(field) {
    ending.delete(field)
    if (!live.ready) return Promise.resolve(false)
    if (live.mine[field]) return Promise.resolve(true)
    if (waiting.has(field)) return waiting.get(field).promise
    const lock = live.locks[field]
    if (lock && lock.membershipId !== state.membershipId) {
      live.warning = lock.name + '님이 수정 중이에요.'
      return Promise.resolve(false)
    }
    let resolve
    const promise = new Promise(done => { resolve = done })
    const timeout = setTimeout(() => {
      waiting.delete(field)
      resolve(false)
    }, 6000)
    const settle = ok => { clearTimeout(timeout); resolve(ok) }
    settle.promise = promise
    waiting.set(field, settle)
    send('LOCK_ACQUIRE', { field })
    return promise
  }

  function release(field) {
    const lockId = live.mine[field]
    if (lockId) send('LOCK_RELEASE', { field, lockId })
    delete live.mine[field]
    ending.delete(field)
  }

  async function end(field) {
    ending.add(field)
    const token = generation
    await waiting.get(field)?.promise
    if (token !== generation || !ending.has(field)) return
    if (live.dirty[field]) await submit(field)
    if (token === generation && ending.has(field) && !saving.has(field)) release(field)
  }

  function save(field) {
    live.dirty[field] = (live.dirty[field] || 0) + 1
    clearTimeout(timers[field])
    timers[field] = setTimeout(() => submit(field), 450)
  }

  function payload(field) {
    if (field === 'COURSE') return { attractionNos: state.items.map(p => p.no) }
    if (field === 'TITLE') {
      if (!state.title.trim()) throw new Error('여행 이름을 입력해 주세요.')
      return { title: state.title.trim() }
    }
    if (field === 'BUDGET') return { budget: state.budget === '' ? null : Number(state.budget) }
    if (!state.startDate || !state.endDate || state.startDate > state.endDate) throw new Error('여행 기간을 확인해 주세요.')
    return { startDate: state.startDate, endDate: state.endDate }
  }

  async function submit(field) {
    clearTimeout(timers[field])
    if (saving.has(field)) return saving.get(field)
    const token = generation
    const operation = (async () => {
      while (live.dirty[field] && token === generation) {
        const revision = live.dirty[field]
        const lockId = live.mine[field]
        if (!lockId) {
          live.warning = '편집 권한을 다시 확인한 후 저장해 주세요.'
          break
        }
        const json = { ...payload(field), membershipId: state.membershipId, lockId, baseVersion: live.versions[field] }
        const result = await request('api/plans/' + state.planId + '/' + field.toLowerCase(),
          { method: field === 'COURSE' ? 'PUT' : 'PATCH', json })
        if (token !== generation) return
        live.versions[field] = result.version
        if (revision === live.dirty[field]) {
          delete live.dirty[field]
          if (field === 'TITLE') state.title = json.title
          if (field === 'COURSE') state.savedOrder = json.attractionNos
        }
        live.warning = ''
      }
    })()
    live.saving = true
    const handled = operation.catch(async e => {
      if (token !== generation) return
      if (field === 'COURSE' || e.code === 'STALE_VERSION') {
        delete live.dirty[field]
        live.versions[field] = -1
        await refresh()
      }
      problem(e)
    }).finally(() => {
      if (token === generation) {
        saving.delete(field)
        live.saving = saving.size > 0
        if (ending.has(field)) release(field)
      }
    })
    saving.set(field, handled)
    await handled
  }

  async function course(edit) {
    if (syncing) return
    const token = generation, version = live.versions.COURSE
    syncing = true
    try {
      if (!await begin('COURSE') || token !== generation) return
      if (version !== live.versions.COURSE) {
        live.warning = '코스가 변경됐어요. 최신 순서를 확인해 주세요.'
        return
      }
      edit()
      live.dirty.COURSE = 1
      await submit('COURSE')
    } finally {
      if (token === generation) { release('COURSE'); syncing = false }
    }
  }
  async function retry() {
    for (const field of Object.keys(live.dirty)) {
      if (await begin(field)) await end(field)
    }
    editor?.resync()
  }
  function waitForMemo() {
    if (!live.memoDirty || !live.ready) return
    return new Promise(resolve => {
      const stop = watch(() => live.memoDirty && live.ready, done)
      const timer = setTimeout(done, 3000)
      function done() {
        stop()
        clearTimeout(timer)
        resolve()
      }
    })
  }
  async function flush() {
    const token = generation
    editor?.flush()
    await Promise.all([...Object.keys(live.dirty).map(end), waitForMemo()])
    if (token !== generation) return false
    if (dirty.value) {
      live.warning ||= '아직 저장되지 않은 내용이 있어요. 연결을 확인한 후 다시 시도해 주세요.'
      return false
    }
    for (const field of Object.keys(live.mine)) release(field)
    reloadList()
    return true
  }
  return { live, dirty }
}
