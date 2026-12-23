import { readonly, ref } from 'vue'
import { request } from '../services/api'
import { load, remove, save } from '../utils/storage'

const user = ref(load('session', null))
const modal = ref(null)
let pendingError = ''
let initialized = false
let revision = 0

export function setUser(member) {
  revision++
  // role 은 관리자 화면(유튜브 채널 관리)을 보여 줄지 정하는 데만 쓴다. 실제 권한 확인은 서버가 한다.
  user.value = member ? {
    id: member.userId ?? member.id,
    name: member.name,
    ...(member.role ? { role: member.role } : {}),
    ...(member.kakaoLogin ? { kakaoLogin: true } : {}),
  } : null
  if (user.value) save('session', user.value)
  else remove('session')
}

// 카카오 로그인 콜백이 실패하면 백엔드가 화면 주소에 ?kakaoError=코드 를 붙여 돌려보낸다.
const kakaoErrors = {
  cancelled: '카카오 로그인을 취소했습니다.',
  state: '로그인 요청이 만료되었습니다. 다시 시도해 주세요.',
  'not-configured': '카카오 로그인이 아직 설정되지 않았습니다. 관리자에게 문의해 주세요.',
}
export function kakaoErrorMessage(code) {
  return kakaoErrors[code] || '카카오 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.'
}

export function useAuth() {
  const initialize = async () => {
    if (initialized) return
    initialized = true
    const token = revision
    try {
      const member = await request('api/members/me')
      if (token === revision) setUser(member)
    } catch (error) {
      if (token === revision && error.status === 401) setUser(null)
    }
  }
  const logout = async () => {
    sessionStorage.removeItem('tripInvite')
    try { await request('api/sessions', { method: 'DELETE' }) } catch { /* 기존 동작: 서버 연결 실패 시에도 화면 로그아웃 */ }
    setUser(null)
    modal.value = null
  }
  return {
    user: readonly(user), modal: readonly(modal), initialize, logout, setUser,
    openAuth: (name, message = '') => { pendingError = message; modal.value = name },
    takeAuthError: () => { const message = pendingError; pendingError = ''; return message },
    closeAuth: () => { modal.value = null },
  }
}
