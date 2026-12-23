<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { connectPlans } from '../../services/planSocket'
import AppModal from '../AppModal.vue'
import PlanList from './PlanList.vue'
import PlanFields from './PlanFields.vue'
import { useAuth } from '../../stores/auth'
import { PLAN_LIMIT, appendPlace, appendPlaces, createPlan, emptyFields, listPlans, planPayload } from '../../services/plans'

/**
 * place: 관광지 한 곳을 담는다. (회원 전용, 새 계획도 이 창에서 만든다)
 * places: 영상 코스의 여러 장소를 담는다. 새 계획은 여행계획 페이지의 초안으로 만들므로 draft 이벤트로 알리고, 비회원도 쓸 수 있다.
 * draft: places 일 때, 쓰던 새 계획 초안. 있으면 이어 담기를 고를 수 있다.
 */
const props = defineProps({ place: Object, places: Array, draft: Object, preferredId: Number })
const emit = defineEmits(['close', 'saved', 'draft'])
const isCourse = computed(() => Boolean(props.places))
const placeLabel = computed(() => {
  if (!isCourse.value) return props.place.title
  return props.places[0].title + (props.places.length > 1 ? ' 외 ' + (props.places.length - 1) + '곳' : '')
})
const summary = ref('')
const { user, modal, openAuth, setUser } = useAuth()
const plans = ref([])
const selected = ref(null)
const creating = ref(false)
const fields = reactive(emptyFields())
const saved = ref(null)
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const unavailable = ref(false)
const doneButton = ref(null)
const current = computed(() => plans.value.find(p => p.planId === selected.value))
const lockedBy = ref('')
const canAdd = computed(() => !lockedBy.value && current.value?.placeCount < PLAN_LIMIT)
watch([selected, () => current.value?.membershipId, creating, saved], (_, previous, cleanup) => {
  lockedBy.value = ''
  const plan = current.value
  if (!plan?.membershipId || creating.value || saved.value) return
  let closed = false
  async function refresh() {
    try {
      const data = await listPlans()
      if (closed) return
      if (!data.some(p => p.planId === selected.value)) {
        unavailable.value = true
        error.value = '이 계획에 더 이상 참여하고 있지 않아요.'
      }
      plans.value = data
    } catch (e) { if (!closed) handleError(e) }
  }
  const channel = connectPlans({
    onOpen: () => channel.send({ type:'SUBSCRIBE', planId:plan.planId, membershipId:plan.membershipId, picker:true }),
    onMessage: ({type, planId, data}) => {
      if (planId !== selected.value) return
      if (type === 'PLAN_SYNC' || type === 'LOCK_CHANGED') {
        const locks = type === 'PLAN_SYNC' ? data.locks : data
        const before = lockedBy.value
        lockedBy.value = locks.find(l => l.field === 'COURSE')?.name || ''
        if ((before && !lockedBy.value) || (type === 'PLAN_SYNC' && data.versions.COURSE !== current.value?.versions.COURSE)) refresh()
      } else if (['ACCESS_REVOKED','PLAN_DELETED','COURSE_CHANGED'].includes(type)) refresh()
    },
  })
  cleanup(() => { closed = true; channel.close() })
})
let revision = 0

function handleError(failure) {
  if (failure.status === 401) {
    setUser(null)
    openAuth('login', '로그인한 후 여행계획에 담아 주세요.')
  } else error.value = failure.message
}

async function loadPlans() {
  const token = ++revision
  loading.value = true
  error.value = ''
  unavailable.value = false
  try {
    const result = await listPlans()
    if (token !== revision) return
    plans.value = result
    const available = result.filter(p => p.placeCount < PLAN_LIMIT)
    selected.value = available.find(p => p.planId === props.preferredId)?.planId ?? available[0]?.planId
    creating.value = false
  } catch (failure) {
    if (token !== revision) return
    unavailable.value = true
    handleError(failure)
  } finally { if (token === revision) loading.value = false }
}

watch(() => user.value?.id, (id, previous) => {
  revision++
  if (previous) Object.assign(fields, emptyFields())
  plans.value = []
  saved.value = null
  busy.value = false
  if (id) loadPlans()
  else if (!modal.value && !isCourse.value) openAuth('login')
}, { immediate: true })
watch(modal, kind => { if (!kind && !user.value && !isCourse.value) emit('close') })
onBeforeUnmount(() => { revision++ })

async function submit() {
  if (busy.value || loading.value || (!creating.value && !canAdd.value)) return
  const token = ++revision
  busy.value = true
  error.value = ''
  try {
    const result = isCourse.value ? await addCourse()
      : creating.value ? await createPlan(planPayload(fields, [props.place.no]))
      : await appendPlace(selected.value, props.place.no, current.value)
    if (token !== revision || !result) return
    saved.value = result
    emit('saved', result.planId)
    await nextTick()
    doneButton.value?.focus()
  } catch (failure) {
    if (token !== revision) return
    if (failure.status === 404) unavailable.value = true
    // 코스는 한 곳씩 담으므로 중간에 실패해도 앞 장소는 담겨 있다. 목록의 장소 수를 새로 읽는다.
    if (failure.code === 'STALE_VERSION' || (isCourse.value && ![401, 404].includes(failure.status))) {
      try {
        const data = await listPlans()
        if (token !== revision) return
        plans.value = data
      } catch (e) { handleError(e); return }
    }
    handleError(failure)
  } finally { if (token === revision) busy.value = false }
}

async function addCourse() {
  const { plan, added, duplicate, overflow } = await appendPlaces(selected.value, props.places.map(place => place.no))
  if (!added) {
    error.value = overflow ? `여행계획에는 최대 ${PLAN_LIMIT}곳까지 담을 수 있어요.` : '이 여행계획에 이미 모두 담긴 장소예요.'
    return null
  }
  summary.value = [
    `${added}곳을 담았어요.`,
    duplicate && `이미 담긴 ${duplicate}곳은 건너뛰었어요.`,
    overflow && `최대 ${PLAN_LIMIT}곳이라 ${overflow}곳은 담지 못했어요.`,
  ].filter(Boolean).join(' ')
  return plan
}

function changeMode(create) {
  creating.value = create
  error.value = ''
  if (create) nextTick(() => document.getElementById('planTitle')?.focus())
}
</script>

<template>
  <AppModal :open="(isCourse || Boolean(user)) && !modal" label="여행계획에 담기" modal-class="plan-picker" @close="!busy && emit('close')">
    <div class="modal-header">
      <h2 class="modal-title">{{ saved ? '여행계획에 담았어요' : creating ? '새 여행계획 만들기' : '여행계획에 담기' }}</h2>
      <button type="button" class="btn-close" aria-label="닫기" :disabled="busy" @click="emit('close')"></button>
    </div>
    <template v-if="saved">
      <div class="modal-body picker-result" role="status">
        <i class="bi bi-check-circle-fill"></i>
        <strong>{{ placeLabel }}</strong>
        <p>‘{{ saved.title }}’에 {{ summary || '담았어요.' }}</p>
      </div>
      <div class="modal-footer">
        <button ref="doneButton" type="button" class="btn btn-light" @click="emit('close')">계속 담기</button>
        <RouterLink class="btn btn-primary" :to="{ name: 'plans', query: { planId: saved.planId } }" @click="emit('close')">여행계획으로 이동<i class="bi bi-arrow-right ms-2"></i></RouterLink>
      </div>
    </template>
    <form v-else @submit.prevent="submit">
      <div class="modal-body">
        <p class="picker-place"><i class="bi bi-geo-alt-fill"></i>{{ placeLabel }}</p>
        <div v-if="isCourse" class="picker-new" role="group" aria-label="새 여행계획">
          <button v-if="draft" type="button" class="picker-option" :disabled="busy" @click="emit('draft', false)">
            <i class="bi bi-pencil-square"></i><span><strong>작성 중인 계획에 이어 담기</strong><small>{{ draft.title || '이름 없는 계획' }} · {{ draft.items.length }}곳</small></span>
          </button>
          <button type="button" class="picker-option" :disabled="busy" @click="emit('draft', true)">
            <i class="bi bi-plus-lg"></i><span><strong>새 여행계획 만들기</strong><small>{{ draft ? '작성 중이던 계획은 지우고 새로 시작해요.' : '이 장소들로 새 계획을 시작해요.' }}</small></span>
          </button>
        </div>
        <p v-if="loading" role="status">여행계획을 불러오는 중이에요.</p>
        <fieldset v-else-if="user && !unavailable" :disabled="busy">
          <template v-if="creating">
            <p v-if="!plans.length" class="text-secondary small">첫 여행계획을 만들면 이 관광지도 함께 담겨요.</p>
            <PlanFields :fields="fields" />
          </template>
          <template v-else>
            <p v-if="lockedBy" class="text-secondary" role="status"><i class="bi bi-lock"></i> {{ lockedBy }}님이 코스를 수정하고 있어요.</p>
            <legend v-if="plans.length">{{ isCourse ? '기존 여행계획에서 선택' : '어떤 여행계획에 담을까요?' }}</legend>
            <PlanList v-if="plans.length" :plans="plans" picking :selected="selected" @select="selected = $event; error = ''" />
            <p v-else-if="isCourse" class="mb-1 text-secondary">아직 저장한 여행계획이 없어요.</p>
            <p v-else class="mb-1 text-secondary">아직 여행계획이 없어요. 새 계획에 이 관광지를 담아 보세요.</p>
            <button v-if="!isCourse" type="button" class="btn btn-link" @click="changeMode(true)"><i class="bi bi-plus-lg me-1"></i>새 여행계획 만들기</button>
          </template>
        </fieldset>
        <p v-if="error" class="text-danger mt-2 mb-0" role="alert">{{ error }}</p>
      </div>
      <div v-if="!loading" class="modal-footer">
        <button v-if="unavailable" type="button" class="btn btn-primary" @click="loadPlans">목록 다시 불러오기</button>
        <template v-else>
          <button type="button" class="btn btn-light" :disabled="busy" @click="creating && plans.length ? changeMode(false) : emit('close')">{{ creating && plans.length ? '목록으로' : '취소' }}</button>
          <button v-if="creating || plans.length" type="submit" class="btn btn-primary" :disabled="busy || (creating ? !fields.startDate || !fields.endDate : !canAdd)">{{ busy ? '담는 중…' : creating ? '만들고 담기' : '이 계획에 담기' }}</button>
        </template>
      </div>
    </form>
  </AppModal>
</template>
