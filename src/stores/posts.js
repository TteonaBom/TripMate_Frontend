import { computed, onMounted, onUnmounted, ref } from 'vue'
import { apiUrl, request } from '../services/api'
import { load, save } from '../utils/storage'

export const photoUrl = (no, id) => apiUrl(`api/posts/${no}/photos/${id}`)

// 서버 게시판 도입 전에 이 브라우저에 저장한 글은 사용자 동의 없이 공개하지 않는다.
function readLocal() {
  const posts = load('posts', [])
  return Array.isArray(posts) ? posts : []
}

export function usePosts(user) {
  const remote = ref([])
  const local = ref(readLocal())
  const loading = ref(false)
  const loadError = ref('')
  // 기기에 저장된 예전 글은 author에 로그인 ID가 있다. 원본은 유지하고 내 글에만 프로필 이름을 적용한다.
  function localPost(post) {
    const mine = !!user.value && post.author === user.value.id
    return { ...post, local: true, mine, author: mine ? user.value.name : post.author, photoCount: 0 }
  }
  const posts = computed(() => [...remote.value, ...local.value.map(localPost)])
  let revision = 0
  async function refresh() {
    const token = ++revision
    loading.value = true
    loadError.value = ''
    try {
      const result = await request('api/posts')
      if (token === revision && Array.isArray(result)) remote.value = result
    } catch (error) {
      if (token === revision) loadError.value = error.message
    } finally {
      if (token === revision) loading.value = false
    }
  }
  function sync(event) {
    if (event.key === 'posts') local.value = readLocal()
    if (event.key === 'boardUpdated') refresh()
  }
  onMounted(() => { window.addEventListener('storage', sync); refresh() })
  onUnmounted(() => window.removeEventListener('storage', sync))

  function changeLocal(post, author, changes) {
    const latest = readLocal()
    const target = latest.find(p => p.no === post.no)
    if (!target || (author && target.author !== author)) throw new Error('이 글을 변경할 수 없습니다.')
    const updated = changes && { ...target, ...changes }
    const next = updated ? latest.map(p => p === target ? updated : p) : latest.filter(p => p !== target)
    if (!save('posts', next)) throw new Error('이 기기에 변경 사항을 저장할 수 없습니다.')
    local.value = next
    return updated
  }
  async function viewPost(post) {
    if (post.local) return { ...localPost(changeLocal(post, null, { hits: post.hits + 1 })), photos: [] }
    const result = await request('api/posts/' + post.no)
    const row = remote.value.find(p => p.no === result.no)
    if (row) row.hits = result.hits
    return result
  }
  function changed() {
    save('boardUpdated', Date.now())
    return refresh()
  }
  async function savePost(draft, author) {
    const { post, title, content, photos } = draft
    if (post?.local && !photos.length) {
      changeLocal(post, author, { title, content })
      return
    }
    const update = post && !post.local
    const form = new FormData()
    form.set('title', title)
    form.set('content', content)
    if (update) form.set('version', post.version)
    for (const photo of photos) {
      if (photo.file) form.append('photos', photo.file)
      else form.append('keep', photo.id)
    }
    await request('api/members/me/posts' + (update ? '/' + post.no : ''), { method: update ? 'PUT' : 'POST', form })
    await changed()
  }
  async function deletePost(post, author) {
    if (post.local) return changeLocal(post, author, null)
    await request(`api/members/me/posts/${post.no}?version=${post.version}`, { method: 'DELETE' })
    await changed()
  }
  return { posts, loading, loadError, refresh, savePost, deletePost, viewPost }
}
