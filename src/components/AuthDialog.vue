<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import AppModal from './AppModal.vue'
import { apiUrl, request } from '../services/api'
import { useAuth } from '../stores/auth'

const { user, modal, openAuth, closeAuth, setUser, takeAuthError } = useAuth()
// 카카오 로그인은 fetch 가 아니라 페이지 이동이다. 백엔드가 카카오 로그인 화면으로 보냈다가 다시 화면으로 돌려보낸다.
const kakaoLoginUrl = apiUrl('api/oauth/kakao')
const fields = reactive({ name: '', userId: '', email: '', password: '', password2: '', saveId: false })
const error = ref('')
const success = ref('')
const busy = ref(false)
const loading = ref(false)
let revision = 0
const headings = {
  signup: ['person-plus', '회원가입', 'TripMate와 함께 여행을 기록해 보세요.'],
  login: ['box-arrow-in-right', '로그인', '다시 만나서 반가워요!'],
  password: ['key', '비밀번호 찾기', '가입한 아이디와 이메일을 입력하면 임시 비밀번호를 알려드려요.'],
  profile: ['person-gear', '회원정보', '이름, 이메일, 비밀번호를 변경할 수 있어요.'],
}
const heading = computed(() => headings[modal.value] || headings.login)
watch(modal, async kind => {
  const token = ++revision
  error.value = ''; success.value = ''; loading.value = false
  Object.assign(fields, { name: '', userId: '', email: '', password: '', password2: '', saveId: false })
  error.value = takeAuthError()
  if (kind === 'login') {
    try { fields.userId = localStorage.getItem('savedId') || ''; fields.saveId = Boolean(fields.userId) } catch {}
  }
  if (kind !== 'profile' || !user.value) return
  fields.userId = user.value.id; fields.name = user.value.name; loading.value = true
  try {
    const member = await request('api/members/me')
    if (token === revision) { fields.name = member.name; fields.email = member.email }
  } catch (failure) {
    if (token !== revision) return
    if (failure.status === 401) { setUser(null); openAuth('login') }
    else error.value = failure.message
  } finally { if (token === revision) loading.value = false }
})
function close() { if (!busy.value) closeAuth() }

async function submit() {
  if (busy.value || loading.value) return
  const kind = modal.value
  error.value = ''; success.value = ''
  if (kind === 'signup' && fields.password !== fields.password2) { error.value = '비밀번호가 서로 다릅니다.'; return }
  busy.value = true
  try {
    if (kind === 'signup') {
      await request('api/members', { method: 'POST', json: { name: fields.name.trim(), userId: fields.userId, email: fields.email, password: fields.password } })
      openAuth('login')
      await nextTick()
      success.value = '가입이 완료되었습니다. 로그인해 주세요.'
    } else if (kind === 'login') {
      const member = await request('api/sessions', { method: 'POST', json: { userId: fields.userId, password: fields.password } })
      try {
        if (fields.saveId) localStorage.setItem('savedId', member.userId)
        else localStorage.removeItem('savedId')
      } catch {}
      setUser(member); closeAuth()
    } else if (kind === 'password') {
      const result = await request('api/members/password-reset', { method: 'POST', json: { userId: fields.userId, email: fields.email } })
      success.value = '임시 비밀번호: ' + result.tempPassword + ' — 로그인 후 회원정보에서 꼭 변경해 주세요.'
    } else if (kind === 'profile') {
      const member = await request('api/members/me', { method: 'PATCH', json: { name: fields.name.trim(), email: fields.email, password: fields.password } })
      setUser(member); closeAuth()
    }
  } catch (failure) { error.value = failure.message }
  finally { busy.value = false }
}
async function withdraw() {
  if (busy.value || !window.confirm('정말 탈퇴하시겠습니까?')) return
  busy.value = true; error.value = ''
  try {
    await request('api/members/me', { method: 'DELETE' })
    setUser(null); closeAuth()
  } catch (failure) {
    if (failure.status === 401) { setUser(null); closeAuth() }
    else error.value = failure.message
  } finally { busy.value = false }
}
</script>

<template>
  <AppModal :open="Boolean(modal)" :label="heading[1]" modal-class="auth-modal" @close="close">
    <form @submit.prevent="submit">
      <div class="modal-header">
        <div class="auth-head"><span class="auth-icon"><i :class="'bi bi-' + heading[0]"></i></span><h2 class="modal-title">{{ heading[1] }}</h2><p>{{ heading[2] }}</p></div>
        <button type="button" class="btn-close" aria-label="닫기" :disabled="busy" @click="close"></button>
      </div>
      <div class="modal-body">
        <p v-if="loading" role="status">회원정보를 불러오는 중…</p>
        <template v-if="modal === 'signup' || modal === 'profile'"><label class="form-label" for="authName">이름</label><input id="authName" v-model="fields.name" class="form-control" maxlength="30" autocomplete="name" required :disabled="loading || busy"></template>
        <label class="form-label" for="authId">아이디 <small v-if="modal === 'signup'">영문·숫자 4~12자</small></label>
        <input id="authId" v-model="fields.userId" class="form-control" autocomplete="username" :pattern="modal === 'signup' ? '[A-Za-z0-9]{4,12}' : undefined" required :disabled="modal === 'profile' || busy">
        <template v-if="modal !== 'login'"><label class="form-label" for="authEmail">이메일</label><input id="authEmail" v-model="fields.email" type="email" class="form-control" maxlength="100" autocomplete="email" required :disabled="loading || busy"></template>
        <template v-if="modal !== 'password'">
          <label class="form-label" for="authPassword">{{ modal === 'profile' ? '새 비밀번호' : '비밀번호' }} <small v-if="modal === 'profile'">변경할 때만 입력</small><small v-else-if="modal === 'signup'">8자 이상</small></label>
          <input id="authPassword" v-model="fields.password" type="password" class="form-control" :autocomplete="modal === 'login' ? 'current-password' : 'new-password'" :minlength="modal === 'login' ? undefined : 8" maxlength="64" :required="modal !== 'profile'" :disabled="busy">
        </template>
        <template v-if="modal === 'signup'"><label class="form-label" for="authConfirm">비밀번호 확인</label><input id="authConfirm" v-model="fields.password2" type="password" class="form-control" autocomplete="new-password" required :disabled="busy"></template>
        <div v-if="modal === 'login'" class="form-check mt-3"><input id="saveId" v-model="fields.saveId" type="checkbox" class="form-check-input"><label class="form-check-label" for="saveId">아이디 저장</label></div>
        <p v-if="error" class="text-danger small mt-2" role="alert">{{ error }}</p>
        <p v-if="success" class="text-success small mt-2" role="status">{{ success }}</p>
        <button class="btn btn-primary btn-auth" :disabled="busy || loading">{{ busy ? '처리 중…' : ({ signup: '가입하기', login: '로그인', password: '임시 비밀번호 받기', profile: '정보 수정' })[modal] }}</button>
        <template v-if="modal === 'login'">
          <p class="auth-divider"><span>또는</span></p>
          <a class="btn btn-kakao" :class="{ disabled: busy }" :href="kakaoLoginUrl" :aria-disabled="busy"><i class="bi bi-chat-fill" aria-hidden="true"></i> 카카오 로그인</a>
          <p class="auth-switch"><button type="button" :disabled="busy" @click="openAuth('password')">비밀번호를 잊으셨나요?</button></p>
          <p class="auth-switch">아직 회원이 아니신가요? <button type="button" :disabled="busy" @click="openAuth('signup')">회원가입</button></p>
        </template>
        <p v-else-if="modal === 'profile'" class="auth-switch"><button type="button" class="text-danger" :disabled="busy || loading" @click="withdraw">회원 탈퇴</button></p>
        <p v-else class="auth-switch"><button type="button" :disabled="busy" @click="openAuth('login')">로그인으로 돌아가기</button></p>
      </div>
    </form>
  </AppModal>
</template>
