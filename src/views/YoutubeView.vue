<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import AppModal from '../components/AppModal.vue'
import PlanMap from '../components/plans/PlanMap.vue'
import PlanFields from '../components/plans/PlanFields.vue'
import { emptyFields } from '../services/plans'
import { useAuth } from '../stores/auth'
import { assetUrl } from '../utils/storage'
import { collectCourse, coursePoints, createPlanFromCourse, embedUrl, formatTime, getCourse, listCourses, MATCH_LABELS, planAttractionNos, SOURCE_LABELS } from '../services/youtube'

const PAGE_SIZE = 12
const { user, openAuth, setUser } = useAuth()
const router = useRouter()

const url = ref('')
const collecting = ref(false)
const formMessage = ref('')
const courses = ref([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const listError = ref('')

const course = ref(null)
const detailError = ref('')
const playFrom = ref(null)
const points = computed(() => coursePoints(course.value))
const planNos = computed(() => planAttractionNos(course.value))
const planning = ref(false)
const savingPlan = ref(false)
const planFields = reactive(emptyFields())
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

async function loadList(target = page.value) {
  loading.value = true; listError.value = ''
  try {
    const result = await listCourses(target, PAGE_SIZE)
    courses.value = result.items; total.value = result.total; page.value = result.page
  } catch (error) {
    listError.value = error.message
  } finally {
    loading.value = false
  }
}

async function collect() {
  formMessage.value = ''
  if (!url.value.trim()) { formMessage.value = '유튜브 영상 주소를 입력해 주세요.'; return }
  if (!user.value) { openAuth('login', '유튜브 코스를 뽑으려면 로그인해 주세요.'); return }
  collecting.value = true
  try {
    const result = await collectCourse(url.value.trim())
    url.value = ''
    await loadList(1)
    show(result)
  } catch (error) {
    if (error.status === 401) openAuth('login', '로그인이 만료되었습니다. 다시 로그인해 주세요.')
    else formMessage.value = error.message
  } finally {
    collecting.value = false
  }
}

function show(detail) { course.value = detail; playFrom.value = null; detailError.value = ''; planning.value = false }
async function open(item) {
  detailError.value = ''
  try { show(await getCourse(item.courseId)) } catch (error) { listError.value = error.message }
}
function close() { course.value = null }

function startPlan() {
  if (!user.value) { openAuth('login', '로그인한 후 여행계획을 만들 수 있어요.'); return }
  Object.assign(planFields, emptyFields(), { title: (course.value.title || '').slice(0, 50) })
  detailError.value = ''
  planning.value = true
  nextTick(() => document.getElementById('planStart')?.focus())
}

async function savePlan() {
  if (savingPlan.value) return
  savingPlan.value = true; detailError.value = ''
  try {
    const plan = await createPlanFromCourse(course.value, planFields)
    course.value = null
    router.push({ name: 'plans', query: { planId: plan.planId } })
  } catch (error) {
    if (error.status === 401) { setUser(null); openAuth('login', '로그인이 만료되었습니다. 다시 로그인해 주세요.') }
    else detailError.value = error.message
  } finally {
    savingPlan.value = false
  }
}

onMounted(() => loadList(1))
</script>

<template>
  <header class="page-hero" :style="{ backgroundImage: 'url(' + assetUrl('img/hero-jeju.webp') + ')' }">
    <div class="page-hero-inner"><p class="page-hero-eyebrow">YOUTUBE COURSE</p><h1>유튜브 추천 코스</h1><p>여행 영상의 설명란과 댓글에서 방문한 장소를 뽑아 관광지와 연결해 드려요.</p></div>
  </header>
  <div class="container">
    <section class="toolbar-card yt-toolbar" aria-label="유튜브 코스 뽑기">
      <form class="yt-form" @submit.prevent="collect">
        <div class="search-input"><i class="bi bi-youtube"></i><input v-model="url" class="form-control" type="text" inputmode="url" placeholder="https://www.youtube.com/watch?v=..." aria-label="유튜브 영상 주소" :disabled="collecting"></div>
        <button class="btn btn-primary" :disabled="collecting"><span v-if="collecting" class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>{{ collecting ? '코스 뽑는 중…' : '코스 뽑기' }}</button>
      </form>
      <p class="yt-help">설명란의 타임스탬프(01:23 장소)·📍 목록 → 시청자 댓글의 타임라인 → AI 분석 순서로 장소를 찾아요.</p>
      <p v-if="formMessage" class="text-danger mb-0 w-100" role="alert">{{ formMessage }}</p>
    </section>
  </div>
  <section class="section pt-5">
    <div class="container">
      <div class="section-head"><h2 class="section-title">모아 본 코스</h2><p>{{ total ? '코스 ' + total + '개' : '' }}</p></div>
      <p v-if="listError" class="text-danger" role="alert">{{ listError }}</p>
      <div v-if="courses.length" class="yt-grid">
        <button v-for="item in courses" :key="item.courseId" type="button" class="yt-card" @click="open(item)">
          <span class="yt-thumb"><img v-if="item.thumbnailUrl" :src="item.thumbnailUrl" alt="" loading="lazy"><span class="yt-source">{{ SOURCE_LABELS[item.extractedBy] }}</span></span>
          <span class="yt-card-body">
            <strong class="yt-title">{{ item.title }}</strong>
            <span class="yt-channel">{{ item.channelTitle }}</span>
            <span class="yt-stats"><span v-if="item.regionName" class="yt-region">{{ item.regionName }}</span>장소 {{ item.placeCount }}곳 · 관광지 연결 {{ item.matchedCount }}곳</span>
          </span>
        </button>
      </div>
      <div v-else-if="!loading && !listError" class="yt-empty"><i class="bi bi-camera-video"></i>아직 모은 코스가 없어요. 여행 영상 주소를 넣어 첫 코스를 뽑아 보세요!</div>
      <nav v-if="pageCount > 1" class="board-pages" aria-label="페이지">
        <button v-for="number in pageCount" :key="number" type="button" :class="{ active: page === number }" :aria-current="page === number ? 'page' : undefined" :aria-label="number + '페이지'" @click="loadList(number)">{{ number }}</button>
      </nav>
    </div>
  </section>

  <AppModal :open="Boolean(course)" :label="course?.title || '유튜브 코스'" size="modal-xl" @close="close">
    <template v-if="course">
      <div class="modal-header">
        <div><h2 class="modal-title">{{ course.title }}</h2><div class="post-meta"><span><i class="bi bi-person-video3"></i>{{ course.channelTitle }}</span><span v-if="course.regionName"><i class="bi bi-geo-alt"></i>{{ course.regionName }}</span><span><i class="bi bi-list-ol"></i>{{ SOURCE_LABELS[course.extractedBy] }}에서 {{ course.placeCount }}곳</span></div></div>
        <button type="button" class="btn-close" aria-label="닫기" @click="close"></button>
      </div>
      <div class="modal-body">
        <div class="yt-detail">
          <div class="yt-media">
            <div class="yt-player"><iframe :key="playFrom ?? 'start'" :src="embedUrl(course.videoId, playFrom)" :title="course.title" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>
            <div v-if="points.length" class="yt-map"><PlanMap :items="points" /></div>
          </div>
          <div class="yt-places">
            <p v-if="!course.places.length" class="yt-empty-small">이 영상에서는 장소 목록을 찾지 못했어요.</p>
            <ol class="yt-place-list">
              <li v-for="place in course.places" :key="place.visitOrder" :class="{ unmatched: !place.attraction }">
                <span class="yt-order">{{ place.visitOrder }}</span>
                <div class="yt-place-body">
                  <div class="yt-place-head"><strong>{{ place.attraction?.title || place.placeName }}</strong><button v-if="place.timestampSec != null" type="button" class="yt-time" :aria-label="formatTime(place.timestampSec) + '부터 재생'" @click="playFrom = place.timestampSec"><i class="bi bi-play-fill"></i>{{ formatTime(place.timestampSec) }}</button></div>
                  <span v-if="place.attraction && place.attraction.title !== place.placeName" class="yt-raw">영상 속 이름: {{ place.placeName }}</span>
                  <span v-if="place.attraction?.addr1" class="yt-addr">{{ place.attraction.addr1 }}</span>
                  <span class="yt-match" :class="place.matchType.toLowerCase()">{{ MATCH_LABELS[place.matchType] }}</span>
                </div>
              </li>
            </ol>
          </div>
        </div>
        <form v-if="planning" class="yt-plan-form" @submit.prevent="savePlan">
          <h3>새 여행계획 만들기 <small>관광지 {{ planNos.length }}곳을 방문 순서대로 담아요</small></h3>
          <PlanFields :fields="planFields" />
          <div class="yt-plan-actions"><button type="button" class="btn btn-light" @click="planning = false">취소</button><button class="btn btn-primary" :disabled="savingPlan">{{ savingPlan ? '만드는 중…' : '여행계획 만들기' }}</button></div>
        </form>
        <p v-if="detailError" class="text-danger mt-3 mb-0" role="alert">{{ detailError }}</p>
      </div>
      <div class="modal-footer">
        <a class="btn btn-light" :href="course.url" target="_blank" rel="noopener noreferrer"><i class="bi bi-youtube"></i> 유튜브에서 보기</a>
        <button v-if="!planning" type="button" class="btn btn-primary" :disabled="!planNos.length" @click="startPlan"><i class="bi bi-journal-plus"></i> 여행계획으로 만들기 ({{ planNos.length }}곳)</button>
      </div>
    </template>
  </AppModal>
</template>
