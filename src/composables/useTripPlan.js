import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { useAuth } from '../stores/auth'
import { request } from '../services/api'
import { load, save } from '../utils/storage'
import { hasCoordinates } from '../data/attractions'
import { PLAN_LIMIT, createPlan, emptyFields, listPlans, planPayload } from '../services/plans'
import { haversine, solveRoute } from '../utils/algorithms'

export const emptyPlan = () => ({ planId: null, ...emptyFields(), items: [], savedOrder: null, dirty: false })
export const fromServer = plan => ({
  planId: plan.planId, title: plan.title, startDate: plan.startDate || '', endDate: plan.endDate || '',
  budget: plan.budget ?? '', memo: plan.memo || '', dirty: false,
  savedOrder: (plan.places || []).map(p => Number(p.attractionNo)),
  items: (plan.places || []).map(p => ({ no: Number(p.attractionNo), title: p.title, addr: p.addr1 || '', type: String(p.contentTypeId ?? ''), image: p.firstImage1 || '', lat: Number(p.latitude), lng: Number(p.longitude) })),
})

export function useTripPlan(initialId) {
  const { user, setUser, openAuth } = useAuth()
  const draft = load('tripPlanDraft', {})
  const ownDraft = draft.owner ? draft.owner === user.value?.id : !draft.planId
  const restore = ownDraft && draft.dirty && (!initialId || draft.planId === initialId)
  const state = reactive(restore ? { ...emptyPlan(), ...draft,
    items: Array.isArray(draft.items) ? draft.items.filter(item => item?.no).slice(0, PLAN_LIMIT) : [],
  } : emptyPlan())
  const plans = ref([])
  const message = ref('')
  const messageKind = ref('')
  const busy = ref(false)
  let restoring = false
  let revision = 0
  let listRevision = 0
  let disposed = false

  const plannedNos = computed(() => state.items.map(item => item.no))
  const routable = computed(() => state.items.every(hasCoordinates))
  const currentDistance = computed(() => state.items.reduce((sum, item, i) => i ? sum + haversine(state.items[i - 1], item) : 0, 0))
  const optimized = computed(() => solveRoute(state.items, 0))
  const savings = computed(() => Math.max(0, currentDistance.value - optimized.value.distance))
  function setMessage(text, kind = '') { message.value = text; messageKind.value = kind }
  function persist() {
    if (!save('tripPlanDraft', { ...state, owner: user.value?.id })) setMessage('브라우저에 초안을 보관할 수 없습니다. 계획을 서버에 저장해 주세요.', 'error')
  }
  watch(() => [state.title, state.startDate, state.endDate, state.budget, state.memo, state.items], () => {
    if (restoring) return
    state.dirty = true
    setMessage(user.value ? '저장하지 않은 변경 사항이 있어요.' : '로그인하면 이 계획을 저장할 수 있어요.')
    persist()
  }, { deep: true, flush: 'sync' })
  function show(next, text = '', kind = '') {
    restoring = true; Object.assign(state, next); restoring = false
    setMessage(text, kind); persist()
  }
  function onError(error) {
    if (error.status === 401) { setUser(null); setMessage('로그인이 만료되었습니다. 다시 로그인해 주세요.', 'error') }
    else setMessage(error.message, 'error')
  }
  function remove(no) { if (!busy.value) state.items = state.items.filter(item => item.no !== Number(no)) }
  function move(from, to) {
    if (busy.value || from === to || from < 0 || from >= state.items.length || to < 0 || to > state.items.length) return
    const items = [...state.items]; const [item] = items.splice(from, 1)
    items.splice(from < to ? to - 1 : to, 0, item); state.items = items
  }
  const confirmDiscard = () => !state.dirty || window.confirm('저장하지 않은 변경 사항이 사라져요. 계속할까요?')
  async function loadList() {
    const token = ++listRevision
    plans.value = []
    if (!user.value) return
    try {
      const result = await listPlans()
      if (!disposed && token === listRevision) {
        plans.value = result
        return result
      }
    } catch (error) { if (!disposed && token === listRevision) onError(error) }
  }
  async function selectPlan(id) {
    if (busy.value || !confirmDiscard()) return false
    if (!id) { show(emptyPlan(), '새 계획을 만들어 보세요.'); return true }
    const token = ++revision; busy.value = true
    try {
      const result = await request('api/plans/' + encodeURIComponent(id))
      if (!disposed && token === revision) show(fromServer(result), "'" + result.title + "' 계획을 불러왔어요.")
    } catch (error) { if (!disposed && token === revision) onError(error) }
    finally { if (token === revision) busy.value = false }
    return true
  }
  async function savePlan() {
    if (busy.value) return
    if (!user.value) { setMessage('로그인하면 계획을 저장할 수 있어요.', 'error'); openAuth('login'); return }
    const token = ++revision; busy.value = true
    try {
      // 이름·기간만 바꿀 때는 다른 화면에서 새로 담은 장소를 덮어쓰지 않는다.
      const nos = plannedNos.value
      const sameOrder = state.savedOrder?.length === nos.length && nos.every((no, i) => state.savedOrder[i] === no)
      const json = planPayload(state, state.planId && sameOrder ? undefined : nos)
      const result = state.planId ? await request('api/plans/' + state.planId, { method: 'PUT', json }) : await createPlan(json)
      if (disposed || token !== revision) return
      show(fromServer(result), '계획을 저장했어요.', 'ok'); await loadList()
    } catch (error) {
      if (disposed || token !== revision) return
      if (error.status === 404) { state.planId = null; persist() }
      onError(error)
    } finally { if (token === revision) busy.value = false }
  }
  async function deletePlan() {
    if (busy.value || !state.planId || !window.confirm("'" + state.title + "' 계획을 삭제할까요?")) return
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
      show(emptyPlan())
    }
    const result = await loadList()
    if (!result || disposed || token !== revision || state.dirty) return
    // 담기 완료 후에는 브라우저에 남은 사본 대신 요청한 계획의 최신 코스를 읽는다.
    const target = initialId || result[0]?.planId
    if (target) await selectPlan(target)
  }, { immediate: true })
  if (state.dirty) setMessage(user.value ? '저장하지 않은 변경 사항이 있어요.' : '로그인하면 이 계획을 저장할 수 있어요.')
  onScopeDispose(() => { disposed = true; revision++; listRevision++ })
  return {
    state, plans, message, messageKind, busy, plannedNos, currentDistance, optimized, savings,
    routable, remove, move, selectPlan, savePlan, deletePlan,
    optimize: () => { if (!busy.value) state.items = optimized.value.order.map(i => state.items[i]) },
    clear: () => { if (!busy.value && window.confirm('담은 장소를 모두 비울까요?')) state.items = [] },
  }
}
