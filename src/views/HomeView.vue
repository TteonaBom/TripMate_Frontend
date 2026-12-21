<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { assetUrl } from '../utils/storage'

const router = useRouter()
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

  <section class="section pt-0">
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
</template>
