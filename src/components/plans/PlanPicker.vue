<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { connectPlans } from '../../services/planSocket'
import AppModal from '../AppModal.vue'
import PlanList from './PlanList.vue'
import PlanFields from './PlanFields.vue'
import { useAuth } from '../../stores/auth'
import { PLAN_LIMIT, appendPlace, createPlan, emptyFields, listPlans, planPayload } from '../../services/plans'

const props = defineProps({ place: { type: Object, required: true }, preferredId: Number })
const emit = defineEmits(['close', 'saved'])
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
  else if (!modal.value) openAuth('login')
}, { immediate: true })
watch(modal, kind => { if (!kind && !user.value) emit('close') })
onBeforeUnmount(() => { revision++ })

async function submit() {
  if (busy.value || loading.value || (!creating.value && !canAdd.value)) return
  const token = ++revision
  busy.value = true
  error.value = ''
  try {
    const result = creating.value
      ? await createPlan(planPayload(fields, [props.place.no]))
      : await appendPlace(selected.value, props.place.no, current.value)
    if (token !== revision) return
    saved.value = result
    emit('saved', result.planId)
    await nextTick()
    doneButton.value?.focus()
  } catch (failure) {
    if (token !== revision) return
    if (failure.status === 404) unavailable.value = true
    if (failure.code === 'STALE_VERSION') {
      try {
        const data = await listPlans()
        if (token !== revision) return
        plans.value = data
      } catch (e) { handleError(e); return }
    }
    handleError(failure)
  } finally { if (token === revision) busy.value = false }
}

function changeMode(create) {
  creating.value = create
  error.value = ''
  if (create) nextTick(() => document.getElementById('planTitle')?.focus())
}
</script>

<template>
  <AppModal :open="Boolean(user) && !modal" label="여행계획에 담기" modal-class="plan-picker" @close="!busy && emit('close')">
    <div class="modal-header">
      <h2 class="modal-title">{{ saved ? '여행계획에 담았어요' : creating ? '새 여행계획 만들기' : '여행계획에 담기' }}</h2>
      <button type="button" class="btn-close" aria-label="닫기" :disabled="busy" @click="emit('close')"></button>
    </div>
    <template v-if="saved">
      <div class="modal-body picker-result" role="status">
        <i class="bi bi-check-circle-fill"></i>
        <strong>{{ place.title }}</strong>
        <p>‘{{ saved.title }}’에 담았어요.</p>
      </div>
      <div class="modal-footer">
        <button ref="doneButton" type="button" class="btn btn-light" @click="emit('close')">계속 담기</button>
        <RouterLink class="btn btn-primary" :to="{ name: 'plans', query: { planId: saved.planId } }">여행계획으로 이동<i class="bi bi-arrow-right ms-2"></i></RouterLink>
      </div>
    </template>
    <form v-else @submit.prevent="submit">
      <div class="modal-body">
        <p class="picker-place"><i class="bi bi-geo-alt-fill"></i>{{ place.title }}</p>
        <p v-if="loading" role="status">여행계획을 불러오는 중이에요.</p>
        <fieldset v-else-if="!unavailable" :disabled="busy">
          <template v-if="creating">
            <p v-if="!plans.length" class="text-secondary small">첫 여행계획을 만들면 이 관광지도 함께 담겨요.</p>
            <PlanFields :fields="fields" />
          </template>
          <template v-else>
            <p v-if="lockedBy" class="text-secondary" role="status"><i class="bi bi-lock"></i> {{ lockedBy }}님이 코스를 수정하고 있어요.</p>
            <legend v-if="plans.length">어떤 여행계획에 담을까요?</legend>
            <PlanList v-if="plans.length" :plans="plans" picking :selected="selected" @select="selected = $event; error = ''" />
            <p v-else class="mb-1 text-secondary">아직 여행계획이 없어요. 새 계획에 이 관광지를 담아 보세요.</p>
            <button type="button" class="btn btn-link" @click="changeMode(true)"><i class="bi bi-plus-lg me-1"></i>새 여행계획 만들기</button>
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
