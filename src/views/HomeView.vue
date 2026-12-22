<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { recommendations } from '../data/recommendations'
import { assetUrl } from '../utils/storage'
import QuickSearch from '../components/home/QuickSearch.vue'

const sections = ['홈', '지역별 관광지', '추천 여행지', '여행계획', '여행정보 공유']
const views = [
  { image: 'hero-hongjecheon.webp', place: '서울 홍제천 인공폭포', query: { area: 1, sigungu: 14, q: '홍제천인공폭포' }, position: '8% center' },
  { image: 'hero-wolji.webp', place: '경주 동궁과 월지', query: { area: 35, sigungu: 2, q: '동궁과 월지' }, position: 'center top' },
  { image: 'hero-seoul.webp', place: '서울 경복궁', query: { area: 1, sigungu: 23, q: '경복궁' } },
  { image: 'hero-seorak.webp', place: '강원 설악산', query: { area: 32, sigungu: 5, q: '설악산' }, position: '71% center' },
  { image: 'hero-apsan.jpg', place: '대구 앞산 해넘이전망대', query: { area: 4, sigungu: 1, q: '앞산 해넘이전망대' } },
  { image: 'hero-ibagu.jpg', place: '부산 친환경 스카이웨이 전망대(이바구길)', query: { area: 6, sigungu: 5, q: '친환경 스카이웨이 전망대(이바구길)' }, position: '34% center' },
]
const gallery = ref(null)
const chapter = ref(0)
const onPaper = ref(false)
const scene = ref(0)
const stopped = ref(false)
const pick = ref(0)
const destination = computed(() => recommendations[pick.value])
const photo = file => assetUrl('img/' + file)
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
let timer
let observer
let touchX

function goTo(index) {
  const panel = gallery.value.children[index]
  panel.querySelector('h1, h2').focus({ preventScroll: true })
  panel.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth' })
}
function advance(step) {
  scene.value = (scene.value + step + views.length) % views.length
}
function changePhoto(step) {
  stopped.value = true
  advance(step)
}
function changePick(step) {
  pick.value = (pick.value + step + recommendations.length) % recommendations.length
}
function swipe(event) {
  if (touchX == null) return
  const dx = event.changedTouches[0].clientX - touchX
  touchX = null
  if (Math.abs(dx) > 45) changePick(dx < 0 ? 1 : -1)
}

onMounted(() => {
  stopped.value = reducedMotion.matches
  timer = setInterval(() => {
    if (chapter.value === 0 && !document.hidden && !stopped.value) advance(1)
  }, 9500)
  // 가운데를 지나는 장면만 표시한다. 스크롤과 키보드 이동은 브라우저에 맡긴다.
  if ('IntersectionObserver' in window) {
    const panels = Array.from(gallery.value.children)
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio < .45) continue
        chapter.value = panels.indexOf(entry.target)
        onPaper.value = entry.target.classList.contains('journal')
      }
    }, { threshold: .45 })
    panels.forEach(panel => observer.observe(panel))
  }
})
onBeforeUnmount(() => {
  clearInterval(timer)
  observer?.disconnect()
})
</script>

<template>
  <div class="journey" :class="{ 'on-paper': onPaper }">
    <nav aria-label="홈 섹션" class="scene-index">
      <button v-for="(name, i) in sections" :key="name" type="button" :aria-current="chapter === i ? 'location' : undefined"
        :aria-label="name" @click="goTo(i)"><span>{{ name }}</span></button>
    </nav>
    <div ref="gallery" class="scenes">
      <header class="scene cover">
        <div class="cover-images" aria-hidden="true">
          <img v-for="(slide, i) in views" :key="slide.image" :src="photo(slide.image)" alt=""
            :class="{ showing: scene === i }" :style="{ objectPosition: slide.position }" :fetchpriority="i === 0 ? 'high' : 'low'">
        </div>
        <div class="cover-title">
          <h1 tabindex="-1">TripMate</h1>
          <div class="photo-controls">
            <RouterLink :to="{ name: 'attractions', query: views[scene].query, hash: '#results' }" @focus="stopped = true"><i class="bi bi-geo-alt" aria-hidden="true"></i>{{ views[scene].place }}</RouterLink>
            <button type="button" aria-label="이전 풍경" @click="changePhoto(-1)"><i class="bi bi-chevron-left"></i></button>
            <button type="button" class="pause" :aria-label="stopped ? '풍경 자동 재생' : '풍경 일시 정지'" @click="stopped = !stopped">
              <i :class="stopped ? 'bi bi-play-fill' : 'bi bi-pause-fill'"></i>
            </button>
            <button type="button" aria-label="다음 풍경" @click="changePhoto(1)"><i class="bi bi-chevron-right"></i></button>
          </div>
        </div>
        <QuickSearch />
        <button type="button" class="next-scene" aria-label="지역별 관광지 소개로 스크롤" @click="goTo(1)"><i class="bi bi-arrow-down"></i></button>
      </header>

      <section class="scene journal explore">
        <div class="pick-gallery" @touchstart.passive="touchX = $event.touches[0].clientX" @touchend="swipe" @touchcancel="touchX = null">
          <RouterLink class="pick-photo" :to="{ name: 'attractions', query: { area: destination.area } }" :aria-label="destination.title + ' 지역 관광지 보기'">
            <img :key="destination.image" :src="photo(destination.image + '.webp')" :alt="destination.alt" loading="lazy">
          </RouterLink>
          <div class="pick-caption">
            <div aria-live="polite"><strong>{{ destination.title }}</strong><p>{{ destination.description }}</p></div>
            <div class="pick-controls">
              <button type="button" aria-label="이전 여행지" @click="changePick(-1)"><i class="bi bi-arrow-left"></i></button>
              <span>{{ pick + 1 }} / {{ recommendations.length }}</span>
              <button type="button" aria-label="다음 여행지" @click="changePick(1)"><i class="bi bi-arrow-right" aria-hidden="true"></i></button>
            </div>
          </div>
        </div>
        <div class="scene-copy">
          <h2 tabindex="-1"><span class="display-type" lang="en">Explore <br>Korea</span>지역별 관광지</h2>
          <p>궁궐을 걷는 오전부터 골목에서 만나는 저녁 한 끼까지.<br>지도에서 가고 싶은 곳을 찾아보세요.</p>
          <RouterLink class="scene-link btn btn-primary rounded-pill" to="/attractions.html">관광지 지도 열기<i class="bi bi-arrow-right" aria-hidden="true"></i></RouterLink>
        </div>
      </section>

      <section class="scene landscape picks">
        <img class="backdrop" :src="photo('hero-seoul.webp')" alt="경복궁 근정전과 앞마당">
        <div class="scene-copy">
          <h2 tabindex="-1"><span class="display-type" lang="en">Travel <br>Picks</span>추천 여행지</h2>
          <p>다트와 룰렛으로 뽑아 보는 다음 여행지.<br>영상 속 여행자가 걸었던 코스도 만나보세요.</p>
          <RouterLink class="scene-link btn btn-ghost" to="/recommend.html">추천 여행지 둘러보기<i class="bi bi-arrow-right" aria-hidden="true"></i></RouterLink>
        </div>
      </section>

      <section class="scene journal itinerary">
        <div class="scene-copy">
          <h2 tabindex="-1"><span class="display-type" lang="en">Travel <br>Plans</span>여행계획</h2>
          <p>친구를 초대해 함께 가고 싶은 장소를 담아보세요.<br>출발지를 바꿔 가며 이동 거리를 비교해 보세요.</p>
          <RouterLink class="scene-link btn btn-primary rounded-pill" to="/plans.html">여행계획 세우기<i class="bi bi-arrow-right" aria-hidden="true"></i></RouterLink>
        </div>
        <img class="journal-photo" :src="photo('jeonju.webp')" alt="전주 한옥마을의 기와지붕" loading="lazy">
      </section>

      <section class="scene landscape stories">
        <img class="backdrop" :src="photo('hero-hongjecheon.webp')" alt="서울 홍제천 인공폭포의 바위 절벽을 따라 흐르는 물줄기" loading="lazy">
        <div class="scene-copy">
          <h2 tabindex="-1"><span class="display-type" lang="en">Travel <br>Stories</span>여행정보 공유</h2>
          <p>다시 가고 싶은 곳과 나만의 여행 팁을<br>다른 여행자들과 공유해 보세요.</p>
          <RouterLink class="scene-link btn btn-ghost" to="/board.html">여행 이야기 보러 가기<i class="bi bi-arrow-right" aria-hidden="true"></i></RouterLink>
        </div>
      </section>
    </div>
  </div>
</template>
