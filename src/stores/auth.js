import { readonly, ref } from 'vue'
import { request } from '../services/api'
import { load, remove, save } from '../utils/storage'

const user = ref(load('session', null))
const modal = ref(null)
let initialized = false
let revision = 0

export function setUser(member) {
  revision++
  user.value = member ? { id: member.userId ?? member.id, name: member.name } : null
  if (user.value) save('session', user.value)
  else remove('session')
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
    try { await request('api/sessions', { method: 'DELETE' }) } catch { /* 기존 동작: 서버 연결 실패 시에도 화면 로그아웃 */ }
    setUser(null)
    modal.value = null
  }
  return {
    user: readonly(user), modal: readonly(modal), initialize, logout, setUser,
    openAuth: name => { modal.value = name },
    closeAuth: () => { modal.value = null },
  }
}
