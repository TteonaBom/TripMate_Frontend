<script setup>
import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../stores/auth'
import { usePosts } from '../stores/posts'
import { assetUrl } from '../utils/storage'

const router = useRouter()
const { user, openAuth } = useAuth()
const { posts, createPost } = usePosts()
const draft = reactive({ title: '', place: '', content: '' })
const message = ref('')
const posted = ref(false)
const paused = ref(false)
const heroIndex = ref(0)
const current = ref(0)
const jumps = ref([])
const heroSlides = [{ image: 'hero-jeju.webp', label: '제주' }, { image: 'hero-seoul.webp', label: '서울' }, { image: 'hero-busan.webp', label: '부산' }]
const recommendations = [
  { image: 'jeju', area: 39, title: '제주 · 성산일출봉', alt: '제주 성산 일출봉에서 내려다본 성산리', description: '푸른 바다와 오름이 만나는 유네스코 세계자연유산' },
  { image: 'busan', area: 6, title: '부산 · 감천문화마을', alt: '부산 감천문화마을의 알록달록한 집들', description: '산비탈을 따라 이어지는 알록달록한 골목 여행' },
  { image: 'gyeongju', area: 35, title: '경주 · 불국사', alt: '경주 불국사 입구 계단과 꽃밭', description: '천년 신라의 숨결이 살아 있는 고즈넉한 산사' },
  { image: 'jeonju', area: 37, title: '전주 · 한옥마을', alt: '전주 한옥마을의 기와지붕', description: '기와지붕 사이로 걷는 한옥 골목과 맛있는 먹거리' },
  { image: 'seorak', area: 32, title: '강원 · 설악산', alt: '단풍이 든 설악산 국립공원의 암봉', description: '기암괴석과 단풍이 어우러진 사계절 명산' },
  { image: 'haeundae', area: 6, title: '부산 · 해운대', alt: '부산 해운대 해수욕장의 야경', description: '반짝이는 마천루와 파도가 함께하는 밤바다' },
]
let touchX = null
let heroTimer
let recoTimer
const offset = (index, active = current.value) => ((index - active + 8) % 6) - 2
function showSlide(index) {
  const next = (index + recommendations.length) % recommendations.length
  jumps.value = recommendations.map((_, i) => Math.abs(offset(i, next) - offset(i)) > 1)
  current.value = next
}
function selectSlide(event, index) {
  if (current.value !== index) { event.preventDefault(); showSlide(index); return }
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return
  event.preventDefault()
  router.push({ name: 'attractions', query: { area: recommendations[index].area } })
}
function onSwipe(event) {
  if (touchX === null) return
  const delta = event.changedTouches[0].clientX - touchX
  touchX = null
  if (Math.abs(delta) > 40) showSlide(current.value + (delta < 0 ? 1 : -1))
}
function submitPost() {
  posted.value = false
  if (!user.value) { message.value = '로그인이 필요합니다.'; openAuth('login'); return }
  if (!draft.title.trim() || !draft.content.trim()) { message.value = '제목과 내용을 입력해 주세요.'; return }
  try {
    createPost({ title: draft.title.trim(), content: (draft.place.trim() ? '📍 ' + draft.place.trim() + '\n\n' : '') + draft.content, author: user.value.id })
    Object.assign(draft, { title: '', place: '', content: '' })
    message.value = '게시판에 등록되었습니다.'; posted.value = true
  } catch (error) { message.value = error.message }
}
watch(user, () => { if (message.value === '로그인이 필요합니다.') message.value = '' })
onMounted(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  heroTimer = setInterval(() => { if (!paused.value && !document.hidden) heroIndex.value = (heroIndex.value + 1) % 3 }, 2000)
  recoTimer = setInterval(() => { if (!paused.value && !document.hidden) showSlide(current.value + 1) }, 4500)
})
onBeforeUnmount(() => { clearInterval(heroTimer); clearInterval(recoTimer) })
</script>

<template>
  <header class="hero carousel slide carousel-fade" @mouseenter="paused = true" @mouseleave="paused = false">
    <div class="carousel-inner">
      <div v-for="(slide, index) in heroSlides" :key="slide.image" class="carousel-item" :class="{ active: heroIndex === index }" :style="{ backgroundImage: 'url(' + assetUrl('img/' + slide.image) + ')' }"></div>
    </div>
    <div class="hero-caption"><p class="hero-eyebrow">TTEONABOM</p><h1>떠나봄으로 추억을 만드세요</h1><p class="hero-desc">제주의 바다부터 서울의 궁궐까지, 전국 관광지 정보를 지도 위에서 한눈에 확인하세요.</p><RouterLink to="/attractions.html" class="btn btn-ghost">MORE <i class="bi bi-arrow-right"></i></RouterLink></div>
    <div class="carousel-indicators"><button v-for="(slide, index) in heroSlides" :key="slide.image" type="button" data-bs-target="" :class="{ active: heroIndex === index }" :aria-current="heroIndex === index" :aria-label="slide.label" @click="heroIndex = index"></button></div>
  </header>

  <section class="section">
    <div class="container">
      <div class="section-head"><h2 class="section-title">떠나봄과 함께하는 특별한 여행</h2><p>공공데이터로 찾고, 지도로 확인하고, 이야기로 나누세요.</p></div>
      <div class="row g-4">
        <div class="col-md-4"><RouterLink class="feature-card" to="/attractions.html"><div class="feature-top bg-sky"><i class="bi bi-geo-alt"></i><div><small>지도에서 한눈에</small><strong>전국 17개 시·도</strong></div></div><div class="feature-body"><h3>지역별 관광지 검색</h3><p>시·도와 시·군·구를 고르면 관광지가 지도 위에 바로 표시돼요.</p></div></RouterLink></div>
        <div class="col-md-4"><RouterLink class="feature-card" to="/attractions.html"><div class="feature-top bg-sunset"><i class="bi bi-bar-chart"></i><div><small>관광지부터 맛집까지</small><strong>8가지 콘텐츠 유형</strong></div></div><div class="feature-body"><h3>유형별 통계 차트</h3><p>숙박·음식점·축제 등 지역의 관광 정보를 유형별로 비교해 보세요.</p></div></RouterLink></div>
        <div class="col-md-4"><RouterLink class="feature-card" to="/board.html"><div class="feature-top bg-violet"><i class="bi bi-chat-heart"></i><div><small>나만의 여행 기록</small><strong>여행 후기 공유</strong></div></div><div class="feature-body"><h3>여행정보 공유 게시판</h3><p>다녀온 여행지의 꿀팁과 후기를 다른 여행자들과 나눠요.</p></div></RouterLink></div>
      </div>
    </div>
  </section>

  <section class="section menu-section">
    <div class="container position-relative">
      <div class="section-head light"><h2 class="section-title">떠나봄 MENU</h2><p>원하는 여행 테마를 골라 바로 찾아보세요.</p></div>
      <div class="menu-grid">
        <RouterLink to="/attractions.html?type=12"><i class="bi bi-tree"></i><span>관광지</span></RouterLink>
        <RouterLink to="/attractions.html?type=14"><i class="bi bi-bank"></i><span>문화시설</span></RouterLink>
        <RouterLink to="/attractions.html?type=15"><i class="bi bi-balloon"></i><span>축제·공연</span></RouterLink>
        <RouterLink to="/attractions.html?type=25"><i class="bi bi-signpost-split"></i><span>여행코스</span></RouterLink>
        <RouterLink to="/attractions.html?type=28"><i class="bi bi-bicycle"></i><span>레포츠</span></RouterLink>
        <RouterLink to="/attractions.html?type=32"><i class="bi bi-building"></i><span>숙박</span></RouterLink>
        <RouterLink to="/attractions.html?type=38"><i class="bi bi-bag"></i><span>쇼핑</span></RouterLink>
        <RouterLink to="/attractions.html?type=39"><i class="bi bi-cup-hot"></i><span>음식점</span></RouterLink>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="container"><div class="section-head"><h2 class="section-title">떠나봄 추천 여행지</h2><p>이번 주말, 이런 곳은 어떠세요?</p></div></div>
    <div class="reco" @mouseenter="paused = true" @mouseleave="paused = false">
      <div class="reco-track" @touchstart.passive="touchX = $event.touches[0].clientX" @touchend="onSwipe">
        <a v-for="(slide, index) in recommendations" :key="slide.image" class="reco-slide" :class="{ active: current === index, jump: jumps[index] }" :href="router.resolve({ name: 'attractions', query: { area: slide.area } }).href" :style="{ '--x': offset(index) - index }" :tabindex="current === index ? 0 : -1" @click="selectSlide($event, index)">
          <img :src="assetUrl('img/' + slide.image + '.webp')" :alt="slide.alt" loading="lazy"><div class="reco-text"><h3>{{ slide.title }}</h3><p>{{ slide.description }}</p></div>
        </a>
      </div>
      <button class="reco-nav prev" aria-label="이전 여행지" @click="showSlide(current - 1)"><i class="bi bi-chevron-left"></i></button>
      <button class="reco-nav next" aria-label="다음 여행지" @click="showSlide(current + 1)"><i class="bi bi-chevron-right"></i></button>
    </div>
    <div class="reco-dots"><button v-for="(slide, index) in recommendations" :key="slide.image" type="button" :class="{ active: current === index }" :aria-label="(index + 1) + '번째 여행지'" :aria-pressed="current === index" @click="showSlide(index)"></button></div>
  </section>

  <section class="section contact-section">
    <div class="container">
      <div class="section-head light"><h2 class="section-title">여행 이야기 남기기</h2><p>작성한 글은 여행정보 공유 게시판에 바로 등록돼요.</p></div>
      <ul class="contact-info">
        <li><i class="bi bi-person-circle"></i><span>{{ user ? user.name + '님으로 작성됩니다' : '로그인 후 작성할 수 있어요' }}</span></li>
        <li><i class="bi bi-journal-text"></i><span>지금까지 <b>{{ posts.length }}</b>개의 여행 이야기</span></li>
        <li><i class="bi bi-arrow-right-circle"></i><RouterLink to="/board.html">게시판 전체 보기</RouterLink></li>
      </ul>
      <form class="contact-form" @submit.prevent="submitPost">
        <div class="row g-3">
          <div class="col-md-6"><input class="form-control" id="qTitle" v-model="draft.title" placeholder="제목" aria-label="제목" required maxlength="60"></div>
          <div class="col-md-6"><input class="form-control" id="qPlace" v-model="draft.place" placeholder="여행지 (예: 제주 성산일출봉)" aria-label="여행지" maxlength="40"></div>
          <div class="col-12"><textarea class="form-control" id="qContent" v-model="draft.content" rows="5" placeholder="여행 이야기를 들려주세요" aria-label="내용" required></textarea></div>
        </div>
        <div class="text-center mt-4"><button class="btn btn-ghost">SEND <i class="bi bi-send"></i></button></div>
        <p class="form-msg" role="status">{{ message }} <RouterLink v-if="posted" to="/board.html" class="text-white fw-bold">글 보러 가기</RouterLink></p>
      </form>
    </div>
  </section>

</template>
