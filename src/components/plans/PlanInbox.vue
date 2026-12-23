<script setup>
import { computed, onScopeDispose, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppModal from '../AppModal.vue'
import { useAuth } from '../../stores/auth'
import { request } from '../../services/api'
import { connectPlans } from '../../services/planSocket'

const emit = defineEmits(['changed'])
const { user, modal, openAuth } = useAuth()
const route = useRoute(), router = useRouter()
const requests = ref([]), invite = ref(null), error = ref(''), busy = ref(false), show = ref(false)
const labels = { PENDING: '승인 대기 중', CANCELLED: '링크 만료 또는 중지', REJECTED: '참여 거절됨', APPROVED: '참여 승인됨' }
const now = ref(Date.now())
const timer = setInterval(() => { now.value = Date.now() }, 1000)
const status = row => row.status === 'PENDING' && row.expiresAt <= now.value ? 'CANCELLED' : row.status
const visible = computed(() => requests.value.filter(r => labels[r.status] && r.status !== 'APPROVED').slice(0, 5))
const time = ms => new Date(ms).toLocaleString('ko-KR', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' })
let channel, revision = 0, loadId = 0

async function load(notify = false) {
  const current = revision, ticket = ++loadId
  try {
    const items = await request('api/plan-requests/me')
    if (current !== revision) return
    if (notify) emit('changed')
    if (ticket !== loadId) return
    // API가 최신 요청부터 반환한다. 재참여 후에는 이전 거절 또는 만료 표시를 숨긴다.
    const latestByPlan = new Map()
    for (const item of items) {
      if (!latestByPlan.has(item.planId)) latestByPlan.set(item.planId, item)
    }
    requests.value = [...latestByPlan.values()]
  } catch (e) {
    if (current === revision && ticket === loadId && e.status !== 401) error.value = e.message
  }
}
watch(() => user.value?.id, id => {
  revision++
  channel?.close()
  requests.value = []
  if (!id) return
  let first = true
  load()
  channel = connectPlans({
    onOpen: () => { load(!first); first = false },
    onMessage: msg => {
      if (['REQUEST_CHANGED', 'ACCESS_REVOKED'].includes(msg.type)) load(true)
    },
  })
}, { immediate:true })
onScopeDispose(() => { revision++; channel?.close(); clearInterval(timer) })

watch(() => [route.query.invitation, user.value?.id, modal.value], async () => {
  const token = sessionStorage.getItem('tripInvite')
  if (!route.query.invitation || !token || modal.value) return
  show.value = true
  if (!user.value) return
  const current = revision
  error.value = ''
  busy.value = true
  try {
    const result = await request('api/plan-invites/preview', { method:'POST', json:{ token } })
    if (current === revision) invite.value = result
  } catch (e) {
    error.value = e.message
    if (e.status === 410) sessionStorage.removeItem('tripInvite')
  } finally { busy.value = false }
}, { immediate:true })

function close(planId) {
  if (busy.value) return
  sessionStorage.removeItem('tripInvite')
  show.value = false
  invite.value = null
  error.value = ''
  router.replace({ name: 'plans', query: typeof planId === 'number' ? { planId } : {} })
}
async function answer(action) {
  error.value = ''
  busy.value = true
  try {
    const res = await request('api/plan-invites/responses', {
      method:'POST', json:{ action, token:sessionStorage.getItem('tripInvite') },
    })
    invite.value.status = res.status
    sessionStorage.removeItem('tripInvite')
    await load()
  } catch (e) { error.value = e.message }
  finally { busy.value = false }
}
const latest = computed(() => {
  const row = invite.value
  if (!row) return ''
  if (row.status === 'PENDING') return status(requests.value.find(r => r.planId === row.planId) || row)
  return row.status === 'OPEN' && row.expiresAt <= now.value ? 'CANCELLED' : row.status
})
function openPlan() {
  close(invite.value.planId)
}
</script>
<template>
  <section v-if="visible.length" class="requests" aria-label="내 참여 요청">
    <strong>내 참여 요청</strong>
    <div v-for="r in visible" :key="r.requestId" class="d-flex justify-content-between gap-2 flex-wrap mt-2">
      <span>{{ r.title }}</span>
      <small>{{ labels[status(r)] }}<template v-if="status(r) === 'PENDING'"> / {{ time(r.expiresAt) }}까지</template></small>
    </div>
  </section>
  <AppModal :open="show && !modal" label="여행계획 초대" @close="close">
    <div class="modal-header">
      <h2 class="modal-title">여행계획 초대</h2>
      <button type="button" class="btn-close" aria-label="닫기" @click="close"></button>
    </div>
    <div class="modal-body">
      <p v-if="error" role="alert" class="text-danger">{{ error }}</p>
      <p v-else-if="!user">로그인하고 초대를 확인해 주세요.</p>
      <template v-else-if="invite">
        <h4>{{ invite.title }}</h4>
        <p>{{ invite.owner }}님의 여행계획이에요.</p>
        <p v-if="latest === 'OPEN'">방장이 승인하면 함께 편집할 수 있어요. 지금 닫아도 마이페이지의 ‘초대와 요청’에서 응답할 수 있어요.</p>
        <p v-else-if="latest === 'CANCELLED'">초대가 만료되거나 중지됐어요. 새 링크를 요청해 주세요.</p>
        <p v-else role="status">{{ labels[latest] || '초대를 거절했어요.' }}</p>
        <small v-if="['OPEN','PENDING'].includes(latest)">승인 기한 {{ time(invite.expiresAt) }}</small>
      </template>
      <p v-else>초대를 확인하고 있어요.</p>
    </div>
    <div class="modal-footer">
      <button v-if="!user" class="btn btn-primary" @click="openAuth('login')">로그인</button>
      <template v-else-if="latest === 'OPEN'">
        <button class="btn btn-light" :disabled="busy" @click="answer('DECLINE')">거절</button>
        <button class="btn btn-primary" :disabled="busy" @click="answer('ACCEPT')">수락하고 참여 요청</button>
      </template>
      <button v-else-if="latest === 'APPROVED'" class="btn btn-primary" @click="openPlan">여행계획 열기</button>
      <button v-else class="btn btn-light" @click="close">닫기</button>
    </div>
  </AppModal>
</template>
<style scoped>
.requests { margin:0 0 18px; padding:18px 22px; border:1px solid #cfe2dc; border-radius:16px; background:#f4faf8; color:#25504a }
</style>
