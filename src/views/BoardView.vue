<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppModal from '../components/AppModal.vue'
import SearchAutocomplete from '../components/SearchAutocomplete.vue'
import { useAuth } from '../stores/auth'
import ReviewPhotos from '../components/board/ReviewPhotos.vue'
import ReviewGallery from '../components/board/ReviewGallery.vue'
import { usePosts, photoUrl } from '../stores/posts'
import { mergeSort } from '../utils/algorithms'
import { assetUrl, today } from '../utils/storage'

const { user, openAuth } = useAuth()
const { posts, loading, loadError, refresh, savePost, deletePost, viewPost } = usePosts(user)
const searchKey = ref('title')
const searchWord = ref('')
const searchTerm = reactive({ key: 'title', word: '' })
const sort = ref('latest')
const page = ref(1)
const currentPost = ref(null)
const busy = ref(false)
const editing = ref(false)
const draft = reactive({ post: null, title: '', content: '', photos: [] })
const error = ref('')
const boardBar = ref(null)
const PAGE_SIZE = 10
const sorts = { latest: (a, b) => Number(!!a.local) - Number(!!b.local) || b.no - a.no, hits: (a, b) => b.hits - a.hits, title: (a, b) => a.title.localeCompare(b.title, 'ko', { numeric: true }) }
const found = computed(() => {
  const matching = posts.value.filter(post => !searchTerm.word || String(post[searchTerm.key]).includes(searchTerm.word))
  return mergeSort(mergeSort(matching, sorts.latest), sorts[sort.value])
})
const pageCount = computed(() => Math.max(1, Math.ceil(found.value.length / PAGE_SIZE)))
const pagePosts = computed(() => found.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))
const groupStart = computed(() => Math.floor((page.value - 1) / 5) * 5 + 1)
const groupEnd = computed(() => Math.min(groupStart.value + 4, pageCount.value))
const pageNumbers = computed(() => Array.from({ length: groupEnd.value - groupStart.value + 1 }, (_, i) => groupStart.value + i))
const owner = computed(() => !!user.value && currentPost.value?.mine === true)
const summary = computed(() => searchTerm.word ? "'" + searchTerm.word + "' 검색 결과 " + found.value.length + '건' : '지금까지 ' + found.value.length + '개의 여행 이야기가 모였어요.')

watch(pageCount, count => { page.value = Math.min(page.value, count) })
watch(sort, () => { page.value = 1 })
watch(() => user.value?.id, () => { editing.value = false; currentPost.value = null })
// 목록에 이미 포함된 제목과 작성자로 자동완성한다.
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
function close() {
  if (busy.value) return
  currentPost.value = null
  editing.value = false
  error.value = ''
  draft.photos = []
}
function write(post = null) {
  if (!user.value) { openAuth('login'); return }
  if (busy.value || (post && !owner.value)) return
  Object.assign(draft, {
    post, title: post?.title || '', content: post?.content || '',
    photos: (post?.photos || []).map(id => ({ id, src: photoUrl(post.no, id) })),
  })
  currentPost.value = null
  error.value = ''
  editing.value = true
}
async function run(action) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (failure) {
    error.value = failure.message
    if (failure.status === 401) openAuth('login', failure.message)
  } finally { busy.value = false }
}
function openPost(post) {
  run(async () => { currentPost.value = await viewPost(post) })
}
function submit() {
  if (!user.value) { close(); openAuth('login'); return }
  if (!draft.title.trim() || !draft.content.trim()) { error.value = '제목과 내용을 입력해 주세요.'; return }
  run(async () => {
    await savePost({ ...draft, title: draft.title.trim() }, user.value.id)
    if (!draft.post || (draft.post.local && draft.photos.length)) {
      searchWord.value = ''; search(); sort.value = 'latest'
    }
    editing.value = false
    draft.photos = []
  })
}
function removePost() {
  if (!owner.value || busy.value || !window.confirm('이 글과 첨부한 사진을 삭제할까요?')) return
  run(async () => {
    await deletePost(currentPost.value, user.value.id)
    currentPost.value = null
  })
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
      <button class="btn btn-primary btn-write" @click="write()" :disabled="busy"><i class="bi bi-pencil-square"></i>글쓰기</button>
    </section>
  </div>
  <section class="section pt-5">
    <div class="container">
      <div class="section-head"><h2 class="section-title">여행 이야기</h2><p>{{ summary }}</p></div>
      <p v-if="loadError" class="text-danger" role="alert">{{ loadError }} <button class="btn btn-link" @click="refresh">다시 시도</button></p>
      <p v-if="error && !editing && !currentPost" class="text-danger" role="alert">{{ error }}</p>
      <div ref="boardBar" class="board-bar"><span>{{ found.length ? page + ' / ' + pageCount + ' 페이지' : '' }}</span><select v-model="sort" class="form-select form-select-sm" aria-label="정렬"><option value="latest">최신순</option><option value="hits">조회순</option><option value="title">제목순</option></select></div>
      <div class="board-card">
        <table class="table board-table align-middle mb-0">
          <thead><tr><th class="col-no d-none d-md-table-cell">번호</th><th>제목</th><th class="col-author">작성자</th><th class="col-hits d-none d-md-table-cell">조회</th><th class="col-date d-none d-sm-table-cell">작성일</th></tr></thead>
          <tbody>
            <tr v-for="post in pagePosts" :key="(post.local ? 'local-' : 'post-') + post.no" tabindex="0" @click="openPost(post)" @keydown.enter="openPost(post)" @keydown.space.prevent="openPost(post)">
              <td class="d-none d-md-table-cell">{{ post.local ? '—' : post.no }}</td><td class="post-title">{{ post.title }}<span v-if="post.local" class="post-local" aria-label="이 기기에만 저장됨"></span><span v-if="post.photoCount" class="post-photos" :aria-label="'사진 ' + post.photoCount + '장'"><i class="bi bi-images" aria-hidden="true"></i> {{ post.photoCount }}</span><span v-if="post.date === today()" class="badge-new">N</span></td>
              <td><span class="author-chip" :title="post.author"><i class="bi bi-person-circle"></i><span>{{ post.author }}</span></span></td><td class="d-none d-md-table-cell">{{ post.hits }}</td><td class="d-none d-sm-table-cell">{{ post.date }}</td>
            </tr>
            <tr v-if="!pagePosts.length && loading"><td colspan="5" role="status">게시글을 불러오는 중…</td></tr>
            <tr v-else-if="!pagePosts.length && !loadError" class="board-empty"><td colspan="5"><i :class="searchTerm.word ? 'bi bi-search' : 'bi bi-journal-text'"></i>{{ searchTerm.word ? '검색 결과가 없습니다.' : '아직 게시글이 없습니다. 첫 여행 이야기를 남겨 보세요!' }}</td></tr>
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
  <AppModal :open="editing" :label="draft.post ? '글수정' : '글쓰기'" size="modal-lg" @close="close">
    <form class="post-form" :aria-busy="busy" @submit.prevent="submit">
      <div class="modal-header">
        <h2 class="modal-title">{{ draft.post ? '글수정' : '글쓰기' }}</h2>
        <button type="button" class="btn-close" :disabled="busy" aria-label="닫기" @click="close"></button>
      </div>
      <div class="modal-body">
        <label class="form-label" for="postSubject">제목</label>
        <input id="postSubject" v-model="draft.title" class="form-control" placeholder="제목을 입력하세요" maxlength="60" :disabled="busy" required>
        <label class="form-label" for="postContent">내용</label>
        <textarea id="postContent" v-model="draft.content" class="form-control" rows="6" placeholder="여행 이야기를 들려주세요" maxlength="10000" :disabled="busy" required></textarea>
        <ReviewPhotos v-model="draft.photos" :disabled="busy" />
        <p v-if="draft.post?.local" class="small mb-0 mt-2">이 기기에만 저장된 글입니다. 사진을 첨부하면 원본은 그대로 두고 새 글로 공개합니다.</p>
        <p v-if="error" class="text-danger mb-0 mt-2" role="alert">{{ error }}</p>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-light" :disabled="busy" @click="close">취소</button>
        <button class="btn btn-primary" :disabled="busy">{{ busy ? '저장 중…' : draft.post?.local && draft.photos.length ? '새 글로 공개' : '저장' }}</button>
      </div>
    </form>
  </AppModal>
  <AppModal :open="Boolean(currentPost)" :label="currentPost?.title || '여행 이야기'" size="modal-lg" @close="close">
    <template v-if="currentPost">
      <div class="modal-header"><div><h2 class="modal-title">{{ currentPost.title }}</h2><div class="post-meta"><span><i class="bi bi-person"></i>{{ currentPost.author }}</span><span><i class="bi bi-calendar3"></i>{{ currentPost.date }}</span><span><i class="bi bi-eye"></i>조회 {{ currentPost.hits }}</span></div></div><button type="button" class="btn-close" aria-label="닫기" @click="close" :disabled="busy"></button></div>
      <div class="modal-body"><ReviewGallery v-if="currentPost.photos?.length" :post="currentPost" /><div class="post-content">{{ currentPost.content }}</div><p v-if="error" class="text-danger" role="alert">{{ error }}</p></div>
      <div v-if="owner" class="modal-footer"><button class="btn btn-outline-secondary" :disabled="busy" @click="write(currentPost)"><i class="bi bi-pencil"></i> 글수정</button><button class="btn btn-outline-danger" :disabled="busy" @click="removePost"><i class="bi bi-trash"></i> 글삭제</button></div>
    </template>
  </AppModal>
</template>
