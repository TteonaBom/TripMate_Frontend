<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { request } from '../../services/api'
import AppModal from '../AppModal.vue'

const props = defineProps({ state: Object, live: Object, editing: Boolean })
const emit = defineEmits(['left'])
const owner = computed(() => props.state.role === 'OWNER')
const path = computed(() => 'api/plans/' + props.state.planId)
const panel = ref(''), links = ref([]), members = ref([]), requests = ref([])
const busy = ref(false), error = ref(''), copied = ref(0), now = ref(Date.now())
const timer = setInterval(() => { now.value = Date.now() }, 1000)
const pending = computed(() => requests.value.filter(r => r.expiresAt > now.value))
const valid = computed(() => links.value.filter(r => r.expiresAt > now.value))
const people = computed(() => Object.values(props.live.people))
const time = n => new Date(n).toLocaleString('ko-KR', { month:'short',day:'numeric',hour:'2-digit',minute:'2-digit' })
const url = token => new URL(import.meta.env.BASE_URL + 'plans.html#invite=' + token, location.origin).href
let epoch = 0
onBeforeUnmount(() => { epoch++; clearInterval(timer) })
async function refresh() {
  const ticket = ++epoch
  if (!owner.value) {
    links.value = members.value = requests.value = []
    panel.value = ''
    return
  }
  try {
    const [waiting, list, invites] = await Promise.all([
      request(path.value + '/join-requests'),
      panel.value === '멤버 관리' ? request(path.value + '/members') : [],
      panel.value === '초대하기' ? request(path.value + '/invites') : [],
    ])
    if (ticket !== epoch) return
    requests.value = waiting
    members.value = list
    links.value = invites
  } catch (e) { if (ticket === epoch) error.value = e.message }
}
watch(() => [props.live.notice, props.live.ready, props.state.role, panel.value], refresh, { immediate:true })

async function action(route, method, json, confirmText) {
  if (busy.value || (confirmText && !window.confirm(confirmText))) return
  busy.value = true
  error.value = ''
  try {
    if (route === '/members/me' && !await props.live.flush()) return
    await request(path.value + route, { method, json })
    if (route === '/members/me') emit('left', '여행계획에서 나왔어요.')
    else await refresh()
  } catch (e) { error.value = e.message }
  finally { busy.value = false }
}
async function copy(link) {
  try {
    await navigator.clipboard.writeText(url(link.token))
    copied.value = link.inviteId
    error.value = ''
  } catch { error.value = '아래 주소를 선택해 복사해 주세요.' }
}
function open(name) {
  panel.value = name
  copied.value = 0
  error.value = ''
}
</script>
<template>
  <section class="people-bar" aria-label="여행 멤버">
    <div class="presence">
      <span class="role">{{ owner ? '방장' : '참여자' }}</span>
      <span class="online" :class="{connected:live.ready}"></span>
      <span v-if="live.ready" :title="people.join(', ')">{{ people.slice(0,3).join(', ') }}{{ people.length > 3 ? ' 외 ' + (people.length-3) + '명' : '' }} 접속 중</span>
      <span v-else>실시간 연결 중…</span>
    </div>
    <div class="d-flex gap-2 flex-wrap">
      <template v-if="owner">
        <button type="button" class="btn btn-sm btn-light" @click="open('초대하기')"><i class="bi bi-link-45deg"></i> 초대하기</button>
        <button type="button" class="btn btn-sm btn-light" @click="open('멤버 관리')">멤버 관리 <span v-if="pending.length" class="badge rounded-pill bg-primary">{{ pending.length }}</span></button>
      </template>
      <button v-if="!editing" type="button" class="btn btn-sm btn-light" :disabled="busy"
        @click="action('/members/me','DELETE',undefined, owner ? '나가면 먼저 참여한 멤버가 방장이 됩니다. 나갈까요?' : '다시 참여하려면 방장의 승인이 필요해요. 나갈까요?')">나가기</button>
    </div>
    <p v-if="error && !panel" role="alert" class="text-danger w-100 mb-0">{{ error }}</p>
  </section>
  <AppModal :open="!!panel && owner" :label="panel" @close="open('')">
    <div class="modal-header">
      <h2 class="modal-title">{{ panel }}</h2>
      <button type="button" class="btn-close" aria-label="닫기" @click="open('')"></button>
    </div>
    <div class="modal-body">
      <strong>{{ state.title }}</strong>
      <p v-if="error" class="text-danger" role="alert">{{ error }}</p>
      <template v-if="panel === '초대하기'">
        <p class="my-2">24시간 안에 방장 승인을 받아야 참여할 수 있어요. 링크가 만료되거나 중지되면 대기 요청도 취소돼요.</p>
        <button class="btn btn-primary w-100 my-2" :disabled="busy" @click="action('/invites','POST')">새 초대 링크 만들기</button>
        <div v-for="link in valid" :key="link.inviteId" class="border-top py-3">
          <div class="d-flex justify-content-between align-items-center">
            <small>{{ time(link.expiresAt) }} 만료</small>
            <button class="btn btn-sm btn-link text-danger" :disabled="busy" @click="action('/invites/'+link.inviteId,'DELETE',undefined,'이 링크의 대기 요청도 취소됩니다. 중지할까요?')">사용 중지</button>
          </div>
          <div v-if="link.token" class="input-group">
            <input aria-label="초대 주소" readonly class="form-control" :value="url(link.token)" @focus="$event.target.select()">
            <button class="btn btn-outline-primary" @click="copy(link)">{{ copied===link.inviteId ? '복사됨' : '링크 복사' }}</button>
          </div>
          <small v-else>다시 복사하려면 새 링크를 발급해 주세요.</small>
        </div>
      </template>
      <template v-else>
        <h3 class="fs-6 mt-4">참여 요청 {{ pending.length }}건</h3>
        <p v-if="!pending.length" class="small text-secondary">대기 중인 요청이 없어요.</p>
        <div v-for="r in pending" :key="r.requestId" class="member-row">
          <span>{{ r.name }}<small class="d-block text-secondary">{{ time(r.expiresAt) }}까지</small></span>
          <button class="btn btn-sm btn-light" :disabled="busy" @click="action('/join-requests/'+r.requestId,'PATCH',{action:'REJECT'})">거절</button>
          <button class="btn btn-sm btn-primary" :disabled="busy" @click="action('/join-requests/'+r.requestId,'PATCH',{action:'APPROVE'})">승인</button>
        </div>
        <h3 class="fs-6 mt-4">참여 중 {{ members.length }}명</h3>
        <div v-for="m in members" :key="m.membershipId" class="member-row">
          <span>{{ m.name }}</span>
          <small v-if="m.role==='OWNER'" class="role">방장</small>
          <button v-else class="btn btn-sm btn-light text-danger" :disabled="busy"
            @click="action('/members/'+m.membershipId,'DELETE',undefined,m.name+'님을 내보낼까요?')">내보내기</button>
        </div>
      </template>
    </div>
  </AppModal>
</template>
<style scoped>
.people-bar,.presence,.member-row{display:flex;align-items:center;gap:10px}
.people-bar{justify-content:space-between;flex-wrap:wrap;margin-bottom:14px;padding:12px 16px;background:#fff;border:1px solid #e0eae8;border-radius:16px}
.presence{font-size:.88rem;color:#425b5a;flex-wrap:wrap}
.online{width:8px;height:8px;border-radius:50%;background:#acaeb0}
.connected{background:#11946c;box-shadow:0 0 0 3px #e1f6ec}
.role{background:#e7f5f2;color:#17665d;font-weight:700;padding:4px 10px;border-radius:20px}
.member-row{padding:12px 0;border-top:1px solid #e8eeed}
.member-row span{flex:1}
</style>
