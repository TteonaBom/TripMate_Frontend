import { readonly, ref } from 'vue'
import { load, save, today } from '../utils/storage'

const stored = load('posts', null)
const posts = ref(Array.isArray(stored) ? stored : [
  { no: 1, title: '첫 번째 여행 글', content: '부산 여행을 다녀온 후기를 공유합니다.', author: 'admin', hits: 0, date: today() },
])
if (!Array.isArray(stored)) save('posts', posts.value)

// 다른 탭에서 작성한 글도 현재 화면과 합치지 않고 저장소의 최신 목록으로 반영합니다.
function syncPosts(event) {
  if (event.key !== 'posts') return
  const latest = load('posts', [])
  if (Array.isArray(latest)) posts.value = latest
}
window.addEventListener('storage', syncPosts)
if (import.meta.hot) import.meta.hot.dispose(() => window.removeEventListener('storage', syncPosts))

function persist(next) {
  if (!save('posts', next)) throw new Error('브라우저 저장 공간에 글을 저장할 수 없습니다.')
  posts.value = next
}

export function usePosts() {
  return {
    posts: readonly(posts),
    createPost({ title, content, author }) {
      const post = { no: Math.max(0, ...posts.value.map(p => p.no)) + 1, title, content, author, hits: 0, date: today() }
      persist([...posts.value, post])
      return post
    },
    updatePost(no, values, author) {
      const target = posts.value.find(post => post.no === no)
      if (!target || target.author !== author) throw new Error('본인이 작성한 글만 수정할 수 있습니다.')
      persist(posts.value.map(post => post.no === no ? { ...post, title: values.title, content: values.content } : post))
    },
    deletePost(no, author) {
      const target = posts.value.find(post => post.no === no)
      if (!target || target.author !== author) throw new Error('본인이 작성한 글만 삭제할 수 있습니다.')
      persist(posts.value.filter(post => post.no !== no))
    },
    viewPost(no) {
      const target = posts.value.find(post => post.no === no)
      if (!target) return null
      const viewed = { ...target, hits: target.hits + 1 }
      persist(posts.value.map(post => post.no === no ? viewed : post))
      return viewed
    },
  }
}
