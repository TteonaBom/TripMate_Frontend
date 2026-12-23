<script setup>
import { computed, onScopeDispose, ref, watch } from 'vue'
import { request } from '../../services/api'
import { connectPlans } from '../../services/planSocket'
import { useAuth } from '../../stores/auth'

const emit = defineEmits(['count'])
const { setUser, openAuth } = useAuth()
const mine = ref([])
const incoming = ref([])
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const feedback = ref('')
const labels = {
  OPEN: '응답 대기', PENDING: '방장 승인 대기', CANCELLED: '링크 만료 또는 중지',
  REJECTED: '참여 거절됨', APPROVED: '참여 중', DECLINED: '초대 거절함', WITHDRAWN: '요청 취소함',
}
const messages = {
  ACCEPT: '참여를 요청했어요.', DECLINE: '초대를 거절했어요.', CANCEL: '참여 요청을 취소했어요.',
  APPROVE: '참여를 승인했어요.', REJECT: '참여 요청을 거절했어요.',
}
const now = ref(Date.now())
const timer = setInterval(() => { now.value = Date.now() }, 1000)
const status = row => ['OPEN', 'PENDING'].includes(row.status) && row.expiresAt <= now.value ? 'CANCELLED' : row.status
const time = ms => new Date(ms).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const pending = computed(() => incoming.value.filter(row => status(row) === 'PENDING'))
const received = computed(() => mine.value.filter(row => status(row) === 'OPEN'))
const history = computed(() => mine.value.filter(row => status(row) !== 'OPEN' && labels[status(row)]))
const groups = computed(() => [
  { title: '받은 초대', rows: received.value, empty: '로그인 후 열어 본 초대 링크가 여기에 표시돼요.', owner: false },
  { title: '내 여행계획에 온 참여 요청', rows: pending.value, empty: '승인을 기다리는 참여 요청이 없어요.', owner: true },
])
watch(() => pending.value.length + received.value.length, count => emit('count', count), { immediate: true })
let disposed = false
let connected = false
let revision = 0

function fail(e) {
  if (e.status === 401) {
    setUser(null)
    openAuth('login', '로그인 후 초대를 확인해 주세요.')
  } else error.value = e.message
}
async function load() {
  const token = ++revision
  error.value = ''
  try {
    const [own, waiting] = await Promise.all([request('api/plan-requests/me'), request('api/plan-requests/incoming')])
    if (disposed || token !== revision) return
    mine.value = own
    incoming.value = waiting
  } catch (e) { if (!disposed && token === revision) fail(e) }
  finally { if (token === revision) loading.value = false }
}
async function respond(row, action) {
  if (busy.value) return
  busy.value = true
  feedback.value = error.value = ''
  const owner = action === 'APPROVE' || action === 'REJECT'
  const path = owner ? 'api/plans/' + row.planId + '/join-requests/' : 'api/plan-requests/me/'
  try {
    await request(path + row.requestId, { method: 'PATCH', json: { action } })
    if (disposed) return
    feedback.value = row.title + ' · ' + messages[action]
    await load()
  } catch (e) {
    if (disposed) return
    if ([403, 404, 410].includes(e.status)) await load()
    if (!disposed) fail(e)
  } finally { busy.value = false }
}
load()
const channel = connectPlans({
  onOpen: () => {
    if (connected) load()
    connected = true
  },
  onMessage: event => { if (['REQUEST_CHANGED', 'ACCESS_REVOKED'].includes(event.type)) load() },
})
onScopeDispose(() => { disposed = true; channel.close(); clearInterval(timer) })
</script>

<template>
  <div class="my-inbox">
    <p v-if="error" role="alert" class="text-danger">{{ error }} <button type="button" class="btn btn-link" @click="load">다시 불러오기</button></p>
    <p v-if="feedback" role="status" class="text-success">{{ feedback }}</p>
    <p v-if="loading" role="status">초대를 확인하고 있어요.</p>
    <template v-else>
      <section v-for="group in groups" :key="group.title">
        <h2>{{ group.title }} <small>{{ group.rows.length }}건</small></h2>
        <p v-if="!group.rows.length" class="empty">{{ group.empty }}</p>
        <p v-else-if="!group.owner" class="hint">초대를 수락하고 방장이 승인하면 여행계획을 함께 편집할 수 있어요.</p>
        <div v-for="row in group.rows" :key="row.requestId" class="invite-row">
          <div>
            <RouterLink v-if="group.owner" :to="{ name: 'plans', query: { planId: row.planId } }">{{ row.title }}</RouterLink>
            <strong v-else>{{ row.title }}</strong>
            <p>{{ row.name }}님{{ group.owner ? '이 참여를 요청했어요.' : '이 초대했어요.' }}</p>
            <small>{{ time(row.expiresAt) }}까지 승인 필요</small>
          </div>
          <div class="invite-actions">
            <button class="btn btn-light" :disabled="busy" @click="respond(row, group.owner ? 'REJECT' : 'DECLINE')">거절</button>
            <button class="btn btn-primary" :disabled="busy" @click="respond(row, group.owner ? 'APPROVE' : 'ACCEPT')">{{ group.owner ? '승인' : '수락하고 참여 요청' }}</button>
          </div>
        </div>
      </section>
      <section v-if="history.length">
        <h2>내 참여 내역</h2>
        <div v-for="row in history" :key="row.requestId" class="invite-row">
          <div>
            <strong>{{ row.title }}</strong>
            <p>방장 {{ row.name }}님</p>
            <small v-if="status(row) === 'PENDING'">{{ time(row.expiresAt) }}까지 승인 필요</small>
          </div>
          <div class="invite-actions">
            <span>{{ labels[status(row)] }}</span>
            <button v-if="status(row) === 'PENDING'" class="btn btn-light" :disabled="busy" @click="respond(row, 'CANCEL')">요청 취소</button>
            <RouterLink v-if="status(row) === 'APPROVED'" class="btn btn-primary" :to="{ name: 'plans', query: { planId: row.planId } }">여행계획 열기</RouterLink>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
section + section { margin-top: 2.6rem; }
h2 small { color: var(--trip-dark); font-size: .93rem; margin-left: .4rem; }
.empty, .hint, .invite-row p, .invite-row small { color: #62697b; }
.empty, .hint { margin: .9rem 0; font-size: .95rem; }
.invite-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .9rem;
  padding: 1.3rem 0; overflow-wrap: anywhere; border-bottom: 1px solid #e2e5ef; }
.invite-row strong, .invite-row a:not(.btn) { color: var(--ink); font-size: 1.08rem; font-weight: 750; }
.invite-row p { font-size: .95rem; margin: .2rem 0 0; }
.invite-actions { display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; font-size: .92rem; }
.btn { padding: .5rem 1.15rem; font-size: .9rem; font-weight: 650; border-radius: 2rem; }
.btn-primary { background: var(--trip-dark); }
@media (max-width: 575px) {
  .invite-actions { width: 100%; }
  .invite-actions .btn { padding-inline: 1rem; }
}
</style>
