import { onScopeDispose, provide, reactive, watch } from 'vue'
import { toPlace } from '../data/attractions'
import { request } from '../services/api'
import { useAuth } from '../stores/auth'

export const favoritesKey = Symbol('favorites')
const path = 'api/members/me/favorites'

// 목록과 상세 창의 하트는 같은 상태를 쓴다. 검색 화면에는 관광지 번호만 가져온다.
export function useFavorites(withPlaces = false) {
  const { user, openAuth, setUser } = useAuth()
  const state = reactive({
    ids: new Set(), places: [], pending: new Set(), loading: false, error: '', load, toggle,
  })
  let revision = 0
  function fail(error) {
    if (error.status === 401) {
      setUser(null)
      openAuth('login', '로그인 후 다시 시도해 주세요.')
    } else state.error = error.message
  }
  async function load() {
    const token = ++revision
    state.ids.clear()
    state.places = []
    state.pending.clear()
    state.error = ''
    state.loading = !!user.value
    if (!user.value) return
    try {
      const result = await request(withPlaces ? path : path + '/ids')
      if (token !== revision) return
      if (withPlaces) state.places = result.map(toPlace)
      state.ids = new Set(withPlaces ? state.places.map(p => p.no) : result)
    } catch (error) {
      if (token === revision) fail(error)
    } finally { if (token === revision) state.loading = false }
  }
  async function toggle(place) {
    if (!user.value) return openAuth('login', '로그인하면 관광지를 찜할 수 있어요.')
    const { no } = place
    if (state.loading || state.pending.has(no)) return
    const token = revision
    const saved = state.ids.has(no)
    state.error = ''
    state.pending.add(no)
    try {
      await request(path + '/' + no, { method: saved ? 'DELETE' : 'PUT' })
      if (token !== revision) return
      if (saved) {
        state.ids.delete(no)
        if (withPlaces) state.places = state.places.filter(p => p.no !== no)
      } else {
        state.ids.add(no)
        if (withPlaces) state.places.unshift(place)
      }
    } catch (error) {
      if (token === revision) fail(error)
    } finally { if (token === revision) state.pending.delete(no) }
  }
  watch(() => user.value?.id, load, { immediate: true })
  onScopeDispose(() => { revision++ })
  provide(favoritesKey, state)
  return state
}
