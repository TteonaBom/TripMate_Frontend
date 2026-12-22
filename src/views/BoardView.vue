<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppModal from '../components/AppModal.vue'
import SearchAutocomplete from '../components/SearchAutocomplete.vue'
import { useAuth } from '../stores/auth'
import { usePosts } from '../stores/posts'
import { mergeSort } from '../utils/algorithms'
import { assetUrl, today } from '../utils/storage'

const { user, openAuth } = useAuth()
const { posts, createPost, updatePost, deletePost, viewPost } = usePosts()
const searchKey = ref('title')
const searchWord = ref('')
const searchTerm = reactive({ key: 'title', word: '' })
const sort = ref('latest')
const page = ref(1)
const viewNo = ref(null)
const editing = ref(false)
const draft = reactive({ no: null, title: '', content: '' })
const error = ref('')
const boardBar = ref(null)
const PAGE_SIZE = 10
const sorts = { latest: (a, b) => b.no - a.no, hits: (a, b) => b.hits - a.hits, title: (a, b) => a.title.localeCompare(b.title, 'ko', { numeric: true }) }
const found = computed(() => {
  const matching = posts.value.filter(post => !searchTerm.word || String(post[searchTerm.key]).includes(searchTerm.word))
  return mergeSort(mergeSort(matching, sorts.latest), sorts[sort.value])
})
const pageCount = computed(() => Math.max(1, Math.ceil(found.value.length / PAGE_SIZE)))
const pagePosts = computed(() => found.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
const groupStart = computed(() => Math.floor((page.value - 1) / 5) * 5 + 1)
const groupEnd = computed(() => Math.min(groupStart.value + 4, pageCount.value))
const pageNumbers = computed(() => Array.from({ length: groupEnd.value - groupStart.value + 1 }, (_, i) => groupStart.value + i))
const currentPost = computed(() => posts.value.find(post => post.no === viewNo.value))
const owner = computed(() => user.value && currentPost.value?.author === user.value.id)
const summary = computed(() => searchTerm.word ? "'" + searchTerm.word + "' 검색 결과 " + found.value.length + '건' : '지금까지 ' + found.value.length + '개의 여행 이야기가 모였어요.')

watch(pageCount, count => { page.value = Math.min(page.value, count) })
watch(sort, () => { page.value = 1 })
watch(user, member => { if (!member) editing.value = false })
// 자동완성: 브라우저에 저장된 글에서 지금 검색 기준(제목/작성자)으로 찾는다. 서버를 부르지 않는다.
const SUGGEST_LIMIT = 8
async function suggestPosts(word) {
  const key = searchKey.value
  const seen = new Set()
  const values = posts.value.map(post => String(post[key] ?? '')).filter(value => value.includes(word) && !seen.has(value) && seen.add(value))
  // 검색어로 시작하는 값을 먼저, 그다음 짧은 값 순
  values.sort((a, b) => Number(!a.startsWith(word)) - Number(!b.startsWith(word)) || a.length - b.length || a.localeCompare(b, 'ko'))
  return values.slice(0, SUGGEST_LIMIT).map(value => ({ key: value, label: value }))
}
function search() { Object.assign(searchTerm, { key: searchKey.value, word: searchWord.value.trim() }); page.value = 1 }
function changePage(value) { page.value = value; boardBar.value?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }
function write() {
  if (!user.value) { openAuth('login'); return }
  Object.assign(draft, { no: null, title: '', content: '' }); error.value = ''; editing.value = true
}
function openPost(post) {
  try { viewPost(post.no); viewNo.value = post.no; error.value = '' } catch (failure) { error.value = failure.message }
}
function edit() {
  if (!owner.value) return
  Object.assign(draft, { no: currentPost.value.no, title: currentPost.value.title, content: currentPost.value.content })
  viewNo.value = null; error.value = ''; editing.value = true
}
function submit() {
  if (!user.value) { editing.value = false; openAuth('login'); return }
  const values = { title: draft.title.trim(), content: draft.content }
  if (!values.title || !values.content.trim()) { error.value = '제목과 내용을 입력해 주세요.'; return }
  try {
    if (draft.no) updatePost(draft.no, values, user.value.id)
    else createPost({ ...values, author: user.value.id })
    editing.value = false; error.value = ''
  } catch (failure) { error.value = failure.message }
}
function removePost() {
  if (!owner.value || !window.confirm('이 글을 삭제할까요?')) return
  try { deletePost(viewNo.value, user.value.id); viewNo.value = null; error.value = '' }
  catch (failure) { error.value = failure.message }
}
</script>

<template>
  <header class="page-hero" :style="{ backgroundImage: 'url(' + assetUrl('img/hero-ibagu.jpg') + ')', backgroundPosition: '34% 44%' }">
    <div class="page-hero-inner"><p class="page-hero-eyebrow">COMMUNITY</p><h1>여행정보 공유</h1><p>다녀온 여행지의 꿀팁과 후기를 다른 여행자들과 나눠 보세요.</p></div>
  </header>
  <div class="container">
    <section class="toolbar-card" aria-label="게시글 검색">
      <form class="board-search" role="search" @submit.prevent="search">
        <select v-model="searchKey" class="form-select" aria-label="검색 기준"><option value="title">제목</option><option value="author">작성자</option></select>
        <div class="search-input"><i class="bi bi-search"></i><SearchAutocomplete v-model="searchWord" :fetch-suggestions="suggestPosts" :delay="80" placeholder="검색어를 입력하세요" aria-label="검색어" @select="search" /></div>
        <button class="btn btn-dark">검색</button>
      </form>
      <button class="btn btn-primary btn-write" @click="write"><i class="bi bi-pencil-square"></i>글쓰기</button>
    </section>
  </div>
  <section class="section pt-5">
    <div class="container">
      <div class="section-head"><h2 class="section-title">여행 이야기</h2><p>{{ summary }}</p></div>
      <p v-if="error && !editing && !currentPost" class="text-danger" role="alert">{{ error }}</p>
      <div ref="boardBar" class="board-bar"><span>{{ found.length ? page + ' / ' + pageCount + ' 페이지' : '' }}</span><select v-model="sort" class="form-select form-select-sm" aria-label="정렬"><option value="latest">최신순</option><option value="hits">조회순</option><option value="title">제목순</option></select></div>
      <div class="board-card">
        <table class="table board-table align-middle mb-0">
          <thead><tr><th class="col-no d-none d-md-table-cell">번호</th><th>제목</th><th class="col-author">작성자</th><th class="col-hits d-none d-md-table-cell">조회</th><th class="col-date d-none d-sm-table-cell">작성일</th></tr></thead>
          <tbody>
            <tr v-for="post in pagePosts" :key="post.no" tabindex="0" @click="openPost(post)" @keydown.enter="openPost(post)" @keydown.space.prevent="openPost(post)">
              <td class="d-none d-md-table-cell">{{ post.no }}</td><td class="post-title">{{ post.title }}<span v-if="post.date === today()" class="badge-new">N</span></td>
              <td><span class="author-chip"><i class="bi bi-person-circle"></i>{{ post.author }}</span></td><td class="d-none d-md-table-cell">{{ post.hits }}</td><td class="d-none d-sm-table-cell">{{ post.date }}</td>
            </tr>
            <tr v-if="!pagePosts.length" class="board-empty"><td colspan="5"><i :class="searchTerm.word ? 'bi bi-search' : 'bi bi-journal-text'"></i>{{ searchTerm.word ? '검색 결과가 없습니다.' : '아직 게시글이 없습니다. 첫 여행 이야기를 남겨 보세요!' }}</td></tr>
          </tbody>
        </table>
      </div>
      <nav v-if="pageCount > 1" class="board-pages" aria-label="페이지">
        <button type="button" :disabled="page === 1" aria-label="첫 페이지" @click="changePage(1)"><i class="bi bi-chevron-double-left"></i></button>
        <button type="button" :disabled="groupStart === 1" aria-label="이전 묶음" @click="changePage(groupStart - 1)"><i class="bi bi-chevron-left"></i></button>
        <button v-for="number in pageNumbers" :key="number" type="button" :class="{ active: page === number }" :aria-current="page === number ? 'page' : undefined" :aria-label="number + '페이지'" @click="changePage(number)">{{ number }}</button>
        <button type="button" :disabled="groupEnd === pageCount" aria-label="다음 묶음" @click="changePage(groupEnd + 1)"><i class="bi bi-chevron-right"></i></button>
        <button type="button" :disabled="page === pageCount" aria-label="마지막 페이지" @click="changePage(pageCount)"><i class="bi bi-chevron-double-right"></i></button>
      </nav>
    </div>
  </section>
  <AppModal :open="editing" :label="draft.no ? '글수정' : '글쓰기'" size="modal-lg" @close="editing = false">
    <form @submit.prevent="submit">
      <div class="modal-header"><h2 class="modal-title">{{ draft.no ? '글수정' : '글쓰기' }}</h2><button type="button" class="btn-close" aria-label="닫기" @click="editing = false"></button></div>
      <div class="modal-body"><label class="form-label" for="postSubject">제목</label><input id="postSubject" v-model="draft.title" class="form-control mb-3" placeholder="제목을 입력하세요" maxlength="60" required><label class="form-label" for="postContent">내용</label><textarea id="postContent" v-model="draft.content" class="form-control" rows="8" placeholder="여행 이야기를 들려주세요" required></textarea><p v-if="error" class="text-danger" role="alert">{{ error }}</p></div>
      <div class="modal-footer"><button type="button" class="btn btn-light" @click="editing = false">취소</button><button class="btn btn-primary">저장</button></div>
    </form>
  </AppModal>
  <AppModal :open="Boolean(currentPost)" :label="currentPost?.title || '여행 이야기'" size="modal-lg" @close="viewNo = null">
    <template v-if="currentPost">
      <div class="modal-header"><div><h2 class="modal-title">{{ currentPost.title }}</h2><div class="post-meta"><span><i class="bi bi-person"></i>{{ currentPost.author }}</span><span><i class="bi bi-calendar3"></i>{{ currentPost.date }}</span><span><i class="bi bi-eye"></i>조회 {{ currentPost.hits }}</span></div></div><button type="button" class="btn-close" aria-label="닫기" @click="viewNo = null"></button></div>
      <div class="modal-body"><div class="post-content">{{ currentPost.content }}</div><p v-if="error" class="text-danger" role="alert">{{ error }}</p></div>
      <div v-if="owner" class="modal-footer"><button class="btn btn-outline-secondary" @click="edit"><i class="bi bi-pencil"></i> 글수정</button><button class="btn btn-outline-danger" @click="removePost"><i class="bi bi-trash"></i> 글삭제</button></div>
    </template>
  </AppModal>
</template>
