<script setup>
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../../stores/auth'
import { request } from '../../services/api'

const props = defineProps({ passwordMode: Boolean })
const router = useRouter()
const { user, openAuth, setUser } = useAuth()
const userId = user.value.id
const member = ref(null)
const emailOptional = ref(false)
const passwords = reactive({ current: '', next: '', confirm: '' })
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const success = ref('')
let disposed = false
onBeforeUnmount(() => { disposed = true })

function fail(failure) {
  if (user.value?.id !== userId) return
  if (failure.status === 401) {
    setUser(null)
    openAuth('login', '로그인 후 다시 시도해 주세요.')
  } else error.value = failure.message
}

async function load() {
  error.value = ''
  loading.value = true
  try {
    const data = await request('api/members/me')
    if (disposed || user.value?.id !== userId) return
    if (data.userId !== userId || !!data.kakaoLogin !== !!user.value.kakaoLogin) setUser(data)
    if (data.userId !== userId) return
    emailOptional.value = data.kakaoLogin && !data.email
    member.value = data
  } catch (failure) { if (!disposed) fail(failure) }
  finally { loading.value = false }
}
onMounted(load)

async function save() {
  if (busy.value || !member.value || (props.passwordMode && member.value.kakaoLogin)) return
  error.value = success.value = ''
  if (props.passwordMode && passwords.next !== passwords.confirm) {
    error.value = '새 비밀번호가 서로 다릅니다.'
    return
  }
  const json = props.passwordMode
    ? { currentPassword: passwords.current, password: passwords.next }
    : { name: member.value.name.trim(), email: (member.value.email || '').trim() }
  busy.value = true
  try {
    const updated = await request('api/members/me', { method: 'PATCH', json })
    if (user.value?.id !== userId) return
    if (props.passwordMode) {
      Object.assign(passwords, { current: '', next: '', confirm: '' })
      success.value = '비밀번호를 변경했어요.'
    } else {
      setUser(updated)
      member.value = updated
      emailOptional.value = updated.kakaoLogin && !updated.email
      success.value = '회원정보를 수정했어요.'
    }
  } catch (failure) { fail(failure) }
  finally { busy.value = false }
}

async function withdraw() {
  if (busy.value || !window.confirm('탈퇴하면 찜한 관광지와 개인 여행계획이 삭제됩니다. 정말 탈퇴하시겠어요?')) return
  busy.value = true
  error.value = success.value = ''
  try {
    await request('api/members/me', { method: 'DELETE' })
    if (user.value?.id !== userId) return
    sessionStorage.removeItem('tripInvite')
    setUser(null)
    if (!disposed) router.replace('/')
  } catch (failure) { fail(failure) }
  finally { busy.value = false }
}
</script>

<template>
  <section class="account-settings" aria-labelledby="account-title">
    <h2 id="account-title">{{ passwordMode ? '비밀번호 변경' : '회원정보' }}</h2>
    <p v-if="loading" role="status">회원정보를 불러오는 중이에요.</p>
    <form v-else-if="member && !(passwordMode && member.kakaoLogin)" @submit.prevent="save" @input="error = success = ''">
      <fieldset :disabled="busy">
        <template v-if="passwordMode">
          <input type="hidden" autocomplete="username" :value="userId">
          <label for="currentPassword">현재 비밀번호</label>
          <input id="currentPassword" v-model="passwords.current" class="form-control" type="password" required maxlength="64" autocomplete="current-password">
          <label for="newPassword">새 비밀번호 <small>8~64자</small></label>
          <input id="newPassword" v-model="passwords.next" class="form-control" type="password" required minlength="8" maxlength="64" autocomplete="new-password">
          <label for="confirmPassword">새 비밀번호 확인</label>
          <input id="confirmPassword" v-model="passwords.confirm" class="form-control" type="password" required maxlength="64" autocomplete="new-password">
        </template>
        <template v-else>
          <p v-if="member.kakaoLogin"><i class="bi bi-chat-fill me-1" aria-hidden="true"></i>카카오로 가입한 계정입니다.</p>
          <template v-else>
            <label for="profileId">아이디</label>
            <input id="profileId" class="form-control" :value="member.userId" autocomplete="username" disabled>
          </template>
          <label for="profileName">{{ member.kakaoLogin ? '닉네임' : '이름' }}</label>
          <input id="profileName" v-model="member.name" class="form-control" required maxlength="30" autocomplete="name">
          <label for="profileEmail">이메일 <small v-if="emailOptional">선택</small></label>
          <input id="profileEmail" v-model="member.email" class="form-control" type="email" :required="!emailOptional" maxlength="100" autocomplete="email">
        </template>
        <button class="btn btn-primary w-100 rounded-pill mt-4 py-2">{{ busy ? '처리 중…' : passwordMode ? '비밀번호 변경' : '회원정보 저장' }}</button>
      </fieldset>
    </form>
    <p v-if="error" class="text-danger" role="alert">{{ error }} <button v-if="!member" class="btn btn-link" @click="load">다시 시도</button></p>
    <p v-if="success" class="text-success" role="status">{{ success }}</p>
    <button v-if="!passwordMode && member" class="btn btn-link text-danger px-0 mt-3" :disabled="busy" @click="withdraw">회원 탈퇴</button>
  </section>
</template>

<style scoped>
.account-settings { max-width: 460px; margin-inline: auto; }
label { display: block; font-size: .94rem; font-weight: 700; margin: 1.3rem 0 .45rem; }
input { padding: .7rem .85rem; }
small, p { color: #656c7f; font-weight: 500; }
p { margin: 1rem 0 0; }
.btn-link { font-size: .9rem; }
</style>
