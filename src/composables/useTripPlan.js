import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { useCollaboration } from './useCollaboration'
import { useAuth } from '../stores/auth'
import { request } from '../services/api'
import { load, remove as removeStorage, save } from '../utils/storage'
import { hasCoordinates } from '../data/attractions'
import { PLAN_LIMIT, appendPlace, createPlan, emptyFields, listPlans, planPayload } from '../services/plans'
import { haversine, solveRoute, solveRouteFrom } from '../utils/algorithms'

export const emptyPlan = () => ({ planId: null, membershipId: null, role: null, versions: null, ...emptyFields(), items: [], savedOrder: null, dirty: false })
export const fromServer = plan => ({
  planId: plan.planId, membershipId: plan.membershipId, role: plan.role, versions: plan.versions,
  title: plan.title, startDate: plan.startDate || '', endDate: plan.endDate || '',
  budget: plan.budget ?? '', memo: plan.memo || '', dirty: false,
  savedOrder: (plan.places || []).map(p => Number(p.attractionNo)),
  items: (plan.places || []).map(p => ({
    no: Number(p.attractionNo), title: p.title, addr: p.addr1 || '', type: String(p.contentTypeId ?? ''),
    image: p.firstImage1 || '', lat: Number(p.latitude), lng: Number(p.longitude), placeMemo: p.placeMemo,
  })),
})

export function useTripPlan(initialId) {
  const { user, setUser, openAuth } = useAuth()
  const state = reactive(emptyPlan())
  const editing = ref(false)
  let original = null
  const plans = ref([])
  const loadingList = ref(false)
  const message = ref('')
  const messageKind = ref('')
  const busy = ref(false)
  let restoring = false
  let revision = 0
  let listRevision = 0
  let disposed = false

  const { live, dirty: liveDirty } = useCollaboration(state, fromServer, leavePlan, loadList)
  function leavePlan(text) {
    revision++
    busy.value = false
    finishEditing()
    show(emptyPlan(), text, 'ok')
    loadList()
  }
  function changeCourse(edit) {
    if (live.active) return live.course(edit)
    edit()
  }

  const plannedNos = computed(() => state.items.map(item => item.no))
  const routable = computed(() => state.items.every(hasCoordinates))
  // 내 위치에서 출발: 위치는 '내 위치에서 출발'을 누를 때만 브라우저에 묻고, 화면 계산에만 쓴다(저장하지 않음).
  const myLocation = ref(null)
  const locating = ref(false)
  const locationError = ref('')
  let locateToken = 0
  function toggleMyLocation() {
    locationError.value = ''
    if (myLocation.value || locating.value) { locateToken++; myLocation.value = null; locating.value = false; return }
    if (!navigator.geolocation) { locationError.value = '이 브라우저는 위치 기능을 지원하지 않아요.'; return }
    const token = ++locateToken; locating.value = true
    navigator.geolocation.getCurrentPosition(position => {
      if (disposed || token !== locateToken) return
      locating.value = false
      myLocation.value = { lat: position.coords.latitude, lng: position.coords.longitude }
    }, error => {
      if (disposed || token !== locateToken) return
      locating.value = false
      locationError.value = error?.code === 1 ? '위치 권한을 허용해야 내 위치에서 출발할 수 있어요.' : '내 위치를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'
    }, { timeout: 10000, maximumAge: 60000 })
  }
  // 내 위치 → 지금 순서의 첫 장소
  const fromMe = computed(() => myLocation.value && state.items.length ? haversine(myLocation.value, state.items[0]) : 0)
  const currentDistance = computed(() => fromMe.value + state.items.reduce((sum, item, i) => i ? sum + haversine(state.items[i - 1], item) : 0, 0))
  // 내 위치를 켜면 내 위치에서 출발하는 최단 순서(첫 장소도 함께 고름), 끄면 지금 첫 장소가 출발지
  const optimized = computed(() => myLocation.value ? solveRouteFrom(myLocation.value, state.items) : solveRoute(state.items, 0))
  const savings = computed(() => Math.max(0, currentDistance.value - optimized.value.distance))
  function setMessage(text, kind = '') { message.value = text; messageKind.value = kind }
  function persist() {
    if (!save('tripPlanDraft', { ...state, owner: user.value?.id })) setMessage('브라우저에 초안을 보관할 수 없습니다. 계획을 서버에 저장해 주세요.', 'error')
  }
  watch(() => [state.title, state.startDate, state.endDate, state.budget, state.memo, state.items], () => {
    if (restoring || !editing.value || state.membershipId) return
    state.dirty = true
    setMessage(user.value ? '저장하지 않은 변경 사항이 있어요.' : '로그인하면 이 계획을 저장할 수 있어요.')
    persist()
  }, { deep: true, flush: 'sync' })
  function show(next, text = '', kind = '') {
    restoring = true; Object.assign(state, next); restoring = false
    setMessage(text, kind)
  }
  function beginEditing() {
    if (busy.value || editing.value) return
    original = { ...state, items: [...state.items] }
    editing.value = true
    setMessage('')
    if (state.membershipId) return
    const draft = load('tripPlanDraft', {})
    const ownDraft = draft.owner ? draft.owner === user.value?.id : !draft.planId
    if (!ownDraft || !draft.dirty || (draft.planId ?? null) !== state.planId) return
    // 다른 화면에서 담은 관광지가 있다면 서버의 최신 목록을 우선한다.
    const sameOrder = JSON.stringify(draft.savedOrder ?? null) === JSON.stringify(state.savedOrder)
    const items = sameOrder && Array.isArray(draft.items)
      ? draft.items.filter(item => item?.no).slice(0, PLAN_LIMIT) : state.items
    show({ ...draft, items, savedOrder: state.savedOrder }, '저장하지 않은 초안을 불러왔어요.')
  }
  function finishEditing() {
    if (state.dirty) removeStorage('tripPlanDraft')
    editing.value = false
    original = null
  }
  function cancelEditing() {
    if (busy.value || !editing.value) return
    if (live.active) { savePlan(); return }
    const previous = original
    finishEditing()
    show(previous)
  }
  /** 다른 화면으로 넘어가기 전에 편집을 마친다. 새 계획은 초안을 남겨 두어 다시 열면 이어서 쓸 수 있다. */
  async function leaveEditing() {
    if (busy.value) return false
    // 보기 화면에서도 공동 메모를 쓰므로, 아직 저장 중인 메모가 있으면 기다린다.
    if (!editing.value) return !live.active || !liveDirty.value || live.flush()
    if (live.active) {
      if (!await live.flush()) { setMessage('저장 대기 중인 내용을 확인해 주세요.', 'error'); return false }
      finishEditing()
    } else if (!state.planId) {
      editing.value = false
      original = null
      show(emptyPlan())
    } else {
      if (!confirmDiscard()) return false
      cancelEditing()
    }
    return true
  }
  function onError(error) {
    if (error.status === 401) { setUser(null); setMessage('로그인이 만료되었습니다. 다시 로그인해 주세요.', 'error') }
    else setMessage(error.message, 'error')
  }
  function canRemove(items, clearAll = false) {
    const notes = items.map(item => live.memos.places[item.placeMemo?.id]).filter(Boolean)
    if (notes.some(note => note.dirty || note.backup)) {
      live.warning = '저장 대기 중인 장소 메모를 먼저 확인해 주세요.'
      return false
    }
    const hasMemo = notes.some(note => note.saved)
    if (clearAll) return window.confirm(hasMemo ? '담은 장소와 각 장소에 쓴 메모를 모두 비울까요?' : '담은 장소를 모두 비울까요?')
    return !hasMemo || window.confirm('장소를 빼면 함께 쓴 장소 메모도 삭제돼요. 계속할까요?')
  }
  function remove(no) {
    if (!editing.value || busy.value || !canRemove(state.items.filter(item => item.no === Number(no)))) return
    return changeCourse(() => { state.items = state.items.filter(item => item.no !== Number(no)) })
  }
  function move(from, to) {
    if (!editing.value || busy.value || from === to || from < 0 || from >= state.items.length || to < 0 || to > state.items.length) return
    return changeCourse(() => {
      const items = [...state.items]
      const [item] = items.splice(from, 1)
      items.splice(from < to ? to - 1 : to, 0, item)
      state.items = items
    })
  }
  // AI 추천 '+ 담기': 추천 기준 장소(afterNo) 바로 다음에 넣는다. 기준이 없으면 맨 뒤에 넣는다.
  // - 저장 전 새 계획(실시간 편집 아님)을 수정 중이면 화면의 목록에만 넣고, 저장은 사용자가 한다.
  // - 저장된 계획은 담기 API 로 서버에 바로 담는다. 실시간 편집 중에는 서버가 새 장소 추가를 받지 않으므로
  //   (순서 변경·삭제만 가능) 같은 담기 API 를 쓰고, 서버가 보내는 COURSE_CHANGED 로 화면이 새로 고쳐진다.
  async function add(item, afterNo = null) {
    if (busy.value || state.items.some(existing => existing.no === item.no)) return
    if (state.items.length >= PLAN_LIMIT) { setMessage('장소는 최대 ' + PLAN_LIMIT + '곳까지 담을 수 있어요.', 'error'); return }
    if (editing.value && !live.active) {
      const after = state.items.findIndex(existing => existing.no === afterNo)
      state.items = state.items.toSpliced(after < 0 ? state.items.length : after + 1, 0, item)
      return
    }
    if (!state.planId) return
    if (live.active) {
      try {
        await appendPlace(state.planId, item.no, { membershipId: state.membershipId, versions: live.versions }, afterNo)
        await live.refresh()
      } catch (error) {
        if (disposed) return
        if (error.status === 404) return leavePlan(error.message)
        live.warning = error.status === 409 ? error.message : '장소를 담지 못했어요. ' + error.message
      }
      return
    }
    const token = ++revision; busy.value = true
    try {
      const result = await appendPlace(state.planId, item.no, state, afterNo)
      if (!disposed && token === revision) show(fromServer(result), item.title + ' 담았어요.', 'ok')
    } catch (error) {
      if (disposed || token !== revision) return
      if (error.status === 404 && state.membershipId) return leavePlan(error.message)
      onError(error)
    } finally { if (token === revision) busy.value = false }
  }
  const confirmDiscard = () => !state.dirty || window.confirm('저장하지 않은 변경 사항이 사라져요. 계속할까요?')
  async function loadList() {
    const token = ++listRevision
    plans.value = []
    loadingList.value = Boolean(user.value)
    if (!user.value) return
    try {
      const result = await listPlans()
      if (!disposed && token === listRevision) {
        plans.value = result
        return result
      }
    } catch (error) { if (!disposed && token === listRevision) onError(error) }
    finally { if (token === listRevision) loadingList.value = false }
  }
  async function selectPlan(id) {
    if (busy.value || !confirmDiscard()) return false
    if (editing.value && live.active) {
      if (!await live.flush()) return false
      finishEditing()
    } else if (editing.value) cancelEditing()
    if (!id) { show(emptyPlan()); return true }
    const token = ++revision; busy.value = true
    try {
      const result = await request('api/plans/' + encodeURIComponent(id))
      if (!disposed && token === revision) show(fromServer(result))
    } catch (error) { if (!disposed && token === revision) onError(error) }
    finally { if (token === revision) busy.value = false }
    return true
  }
  async function savePlan() {
    if (busy.value || !editing.value) return
    if (!user.value) { setMessage('로그인하면 계획을 저장할 수 있어요.', 'error'); openAuth('login'); return }
    if (live.active) {
      if (await live.flush()) { finishEditing(); setMessage('저장됐어요.', 'ok') }
      else setMessage('저장 대기 중인 내용을 확인해 주세요.', 'error')
      return
    }
    const token = ++revision; busy.value = true
    try {
      // 이름·기간만 바꿀 때는 다른 화면에서 새로 담은 장소를 덮어쓰지 않는다.
      const nos = plannedNos.value
      const sameOrder = state.savedOrder?.length === nos.length && nos.every((no, i) => state.savedOrder[i] === no)
      const json = planPayload(state, state.planId && sameOrder ? undefined : nos)
      const result = state.planId ? await request('api/plans/' + state.planId, { method: 'PUT', json }) : await createPlan(json)
      if (disposed || token !== revision) return
      finishEditing()
      show(fromServer(result), '계획을 저장했어요.', 'ok'); await loadList()
    } catch (error) {
      if (disposed || token !== revision) return
      if (error.status === 404 && state.membershipId) return leavePlan(error.message)
      onError(error)
    } finally { if (token === revision) busy.value = false }
  }
  async function deletePlan() {
    if (busy.value || !state.planId || !window.confirm("'" + state.title + "' 계획을 삭제할까요? 모든 참여자의 일정과 메모가 삭제됩니다.")) return
    const token = ++revision; busy.value = true
    try {
      await request('api/plans/' + state.planId, { method: 'DELETE' })
      if (disposed || token !== revision) return
      show(emptyPlan(), '계획을 삭제했어요.', 'ok'); await loadList()
    } catch (error) { if (!disposed && token === revision) onError(error) }
    finally { if (token === revision) busy.value = false }
  }
  watch(() => user.value?.id, async (id, previous) => {
    const token = ++revision
    busy.value = false
    if (previous && id !== previous) {
      initialId = null
      finishEditing()
      show(emptyPlan())
    }
    await loadList()
    if (!id || disposed || token !== revision || editing.value) return
    // 담기 완료 후에는 브라우저에 남은 사본 대신 요청한 계획의 최신 코스를 읽는다.
    if (initialId) await selectPlan(initialId)
  }, { immediate: true })
  onScopeDispose(() => { disposed = true; revision++; listRevision++ })
  return {
    state, plans, live, liveDirty, leavePlan, loadList, loadingList, editing, beginEditing, cancelEditing, leaveEditing, message, messageKind, busy, plannedNos, currentDistance, optimized, savings,
    myLocation, locating, locationError, toggleMyLocation, fromMe,
    routable, add, remove, move, selectPlan, savePlan, deletePlan,
    optimize: () => { if (editing.value && !busy.value) return changeCourse(() => { state.items = optimized.value.order.map(i => state.items[i]) }) },
    clear: () => { if (editing.value && !busy.value && canRemove(state.items, true)) return changeCourse(() => { state.items = [] }) },
  }
}
