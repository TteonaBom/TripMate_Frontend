<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AttractionMap from '../components/attractions/AttractionMap.vue'
import AttractionChart from '../components/attractions/AttractionChart.vue'
import AttractionDetail from '../components/attractions/AttractionDetail.vue'
import FavoriteButton from '../components/attractions/FavoriteButton.vue'
import { useFavorites } from '../composables/useFavorites'
import PlanPicker from '../components/plans/PlanPicker.vue'
import SearchAutocomplete from '../components/SearchAutocomplete.vue'
import { attractionApi, suggestAttractions } from '../services/attractions'
import { TYPES, ICONS, formatKm, hasCoordinates, toPlace, toPoint } from '../data/attractions'
import { nearestFirst } from '../utils/algorithms'
import { assetUrl } from '../utils/storage'

const route = useRoute()
const router = useRouter()
const favorites = useFavorites()
const pendingPlace = ref(null)
const preferredPlan = ref(Number(route.query.planId))
function choosePlan(place) {
  detail.value = null
  pendingPlace.value = place
}
const filters = reactive({ area: '', sigungu: '', type: '', keyword: '' })
const sidos = ref([])
const guguns = ref([])
const places = ref([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const loadingMore = ref(false)
const loadingDistricts = ref(false)
const error = ref('')
const filterError = ref('')
const moreError = ref('')
const stats = ref(null)
const statsMessage = ref('')
const selectedNo = ref(null)
const detail = ref(null)
const sortMode = ref('default')
const origin = ref(null)
const sortNote = ref('')
const mapView = ref(null)
const list = ref(null)
const keywordInput = ref(null)
let revision = 0
let disposed = false
const activeQuery = ref({})
const queryText = value => typeof value === 'string' ? value : ''
const rows = computed(() => {
  const all = places.value.map(place => ({ place }))
  if (sortMode.value !== 'near' || !origin.value) return all
  const located = places.value.filter(place => hasCoordinates(toPoint(place)))
  const ordered = nearestFirst(located.map(toPoint), origin.value).map(item => ({ place: located[item.index], distance: item.distance }))
  const ids = new Set(ordered.map(row => row.place.no))
  return [...ordered, ...all.filter(row => !ids.has(row.place.no))]
})
const summary = computed(() => {
  if (!activeQuery.value.area && !activeQuery.value.keyword && !loading.value && !places.value.length) return '시·도를 선택하거나 키워드로 검색하면 관광지가 지도에 표시됩니다.'
  const applied = activeQuery.value
  return [
    applied.keyword && "'" + applied.keyword + "' 검색",
    applied.area ? sidos.value.find(area => String(area.sidoCode) === applied.area)?.sidoName || '선택한 지역' : '전국',
    applied.sigungu && guguns.value.find(area => String(area.gugunCode) === applied.sigungu)?.gugunName,
    TYPES[applied.type] || '전체 테마',
  ].filter(Boolean).join(' · ')
})
const emptyMessage = computed(() => error.value || (loading.value ? '불러오는 중…' : !activeQuery.value.area && !activeQuery.value.keyword ? '시·도를 선택하거나 키워드로 검색해 보세요.' : '조건에 맞는 장소가 없습니다.'))
const emptyIcon = computed(() => error.value ? 'exclamation-circle' : loading.value ? 'hourglass-split' : 'search')
function fetchPage(query, number) {
  return attractionApi('api/attractions', { sido: query.area, gugun: query.sigungu, type: query.type, keyword: query.keyword, page: number, size: 50 })
}
async function initializeAreas() {
  filterError.value = ''
  try { const result = await attractionApi('api/sidos'); if (!disposed) sidos.value = result }
  catch (failure) { if (!disposed) filterError.value = failure.message }
}
async function synchronize() {
  const token = ++revision
  const query = {
    area: queryText(route.query.area), sigungu: queryText(route.query.sigungu),
    type: TYPES[queryText(route.query.type)] ? queryText(route.query.type) : '',
    keyword: queryText(route.query.q).slice(0, 30),
  }
  if (!query.area) query.sigungu = ''
  activeQuery.value = query
  Object.assign(filters, query)
  places.value = []; total.value = 0; page.value = 1; selectedNo.value = null; detail.value = null
  error.value = ''; moreError.value = ''; loadingMore.value = false
  stats.value = null; statsMessage.value = query.area ? '통계를 불러오는 중…' : ''
  guguns.value = []; loadingDistricts.value = Boolean(query.area)
  const current = () => !disposed && token === revision
  loading.value = Boolean(query.area || query.keyword)
  const tasks = []
  if (query.area) {
    tasks.push(attractionApi('api/sidos/' + encodeURIComponent(query.area) + '/guguns')
      .then(result => { if (current()) guguns.value = result })
      .catch(failure => { if (current()) filterError.value = failure.message })
      .finally(() => { if (current()) loadingDistricts.value = false }))
    tasks.push(attractionApi('api/attractions/stats', { sido: query.area, gugun: query.sigungu })
      .then(result => { if (current()) stats.value = result })
      .catch(failure => { if (current()) statsMessage.value = failure.message }))
  }
  if (loading.value) {
    tasks.push(fetchPage(query, 1).then(result => {
      if (!current()) return
      places.value = result.items.map(toPlace); total.value = result.total
    }).catch(failure => { if (current()) error.value = failure.message })
      .finally(() => { if (current()) loading.value = false }))
  }
  await Promise.all(tasks)
}
async function search(resetDistrict = false) {
  if (resetDistrict) filters.sigungu = ''
  const query = Object.fromEntries(Object.entries({ area: filters.area, sigungu: filters.sigungu, type: filters.type, q: filters.keyword.trim(), planId: route.query.planId }).filter(([, value]) => value))
  const target = router.resolve({ name: 'attractions', query }).fullPath
  if (route.fullPath === target) await synchronize()
  else await router.replace({ name: 'attractions', query })
}
async function loadMore() {
  if (loadingMore.value) return
  const token = revision; const number = page.value + 1
  loadingMore.value = true; moreError.value = ''
  try {
    const result = await fetchPage(activeQuery.value, number)
    if (disposed || token !== revision) return
    places.value = [...places.value, ...result.items.map(toPlace)]; total.value = result.total; page.value = number
  } catch (failure) { if (!disposed && token === revision) moreError.value = failure.message }
  finally { if (!disposed && token === revision) loadingMore.value = false }
}
function setOrigin(point, label) { origin.value = { ...point, label }; sortNote.value = label }
function setSort(mode) {
  sortMode.value = mode
  if (mode === 'default') { origin.value = null; sortNote.value = ''; return }
  const fallback = reason => { if (!disposed && sortMode.value === 'near') setOrigin(mapView.value.center(), '지도 중심 기준 (' + reason + ')') }
  if (!navigator.geolocation) { fallback('위치 기능 미지원'); return }
  sortNote.value = '내 위치 확인 중…'
  navigator.geolocation.getCurrentPosition(position => {
    if (!disposed && sortMode.value === 'near') setOrigin({ lat: position.coords.latitude, lng: position.coords.longitude }, '내 위치 기준')
  }, () => fallback('위치 권한 없음'), { timeout: 8000, maximumAge: 60000 })
}
function focus(no, fromMap = false) {
  selectedNo.value = no
  if (fromMap) list.value?.querySelector('[data-no="' + no + '"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  else mapView.value?.focus(no)
}
async function showMap(no) { detail.value = null; await nextTick(); mapView.value?.scrollIntoView(); focus(no) }
// 자동완성: 지금 고른 시·도, 시·군·구, 테마 안에서만 추천한다.
const suggestKeyword = (keyword, signal) => suggestAttractions({ keyword, sido: filters.area, gugun: filters.sigungu, type: filters.type }, signal)
function clearKeyword() { filters.keyword = ''; keywordInput.value?.focus(); search() }
watch(() => route.query, synchronize, { immediate: true })
onMounted(initializeAreas)
onBeforeUnmount(() => { disposed = true; revision++ })
</script>

<template>
  <header class="page-hero" :style="{ backgroundImage: 'url(' + assetUrl('img/hero-seoul.webp') + ')' }"><div class="page-hero-inner"><p class="page-hero-eyebrow">ATTRACTIONS</p><h1>지역별 관광지 정보</h1><p>지역과 테마를 고르면 전국의 관광 정보를 지도 위에 바로 보여드려요.</p></div></header>
  <div class="container"><section class="filter-card" aria-label="검색 조건">
    <div class="row g-3">
      <div class="col-md-6 col-lg-3"><label class="filter-label" for="sido"><i class="bi bi-geo-alt"></i>시·도</label><select id="sido" v-model="filters.area" class="form-select" @change="search(true)"><option value="">시도 전체</option><option v-for="area in sidos" :key="area.sidoCode" :value="String(area.sidoCode)">{{ area.sidoName }}</option></select></div>
      <div class="col-md-6 col-lg-3"><label class="filter-label" for="sigungu"><i class="bi bi-pin-map"></i>시·군·구</label><select id="sigungu" v-model="filters.sigungu" class="form-select" :disabled="!filters.area || loadingDistricts" @change="search()"><option value="">{{ loadingDistricts ? '불러오는 중…' : '시군구 전체' }}</option><option v-for="district in guguns" :key="district.gugunCode" :value="String(district.gugunCode)">{{ district.gugunName }}</option></select></div>
      <div class="col-lg-6"><label class="filter-label" for="keyword"><i class="bi bi-search"></i>키워드 검색</label><form class="keyword-box" role="search" @submit.prevent="search()"><SearchAutocomplete id="keyword" ref="keywordInput" v-model="filters.keyword" :fetch-suggestions="suggestKeyword" placeholder="예: 성산일출봉, 해수욕장, 한옥" maxlength="30" @select="search()" /><button v-if="filters.keyword" type="button" class="keyword-clear" aria-label="검색어 지우기" @click="clearKeyword"><i class="bi bi-x-circle-fill"></i></button><button class="btn btn-primary">검색</button></form></div>
      <div class="col-12"><span id="ctypeLabel" class="filter-label"><i class="bi bi-grid"></i>여행 테마</span><div class="type-chips" role="group" aria-labelledby="ctypeLabel"><button v-for="[id, name] in [['', '전체'], ...Object.entries(TYPES)]" :key="id" type="button" class="type-chip" :class="{ active: filters.type === id }" :aria-pressed="filters.type === id" @click="filters.type = id; search()"><i :class="'bi bi-' + ICONS[id]"></i>{{ name }}</button></div></div>
      <p v-if="filterError" class="text-danger mb-0" role="alert">{{ filterError }} <button type="button" class="btn btn-link p-0" @click="initializeAreas(); synchronize()">다시 시도</button></p>
    </div>
  </section></div>
  <section id="results" class="section pt-5"><div class="container">
    <div class="section-head"><h2 class="section-title">지도에서 보는 관광지</h2><p>{{ summary }}</p></div>
    <div class="row g-4">
      <div class="col-lg-8"><AttractionMap ref="mapView" :places="places" :selected-no="selectedNo" :origin="origin" @focus="focus($event, true)" @detail="detail = $event" @add-to-plan="choosePlan" /></div>
      <div class="col-lg-4"><div class="list-card">
        <div class="list-card-head"><strong>관광지 목록</strong><span v-if="!loading && total">총 {{ total.toLocaleString() }}건 중 {{ places.length }}건</span></div>
        <div class="list-sort"><div class="sort-toggle" role="group" aria-label="목록 정렬"><button type="button" :class="{ active: sortMode === 'default' }" :aria-pressed="sortMode === 'default'" @click="setSort('default')">기본순</button><button type="button" :class="{ active: sortMode === 'near' }" :aria-pressed="sortMode === 'near'" @click="setSort('near')"><i class="bi bi-crosshair"></i>가까운 순</button></div><span>{{ sortNote }}</span></div>
        <p v-if="favorites.error" class="text-danger small px-3 mb-1" role="alert">{{ favorites.error }} <button class="btn btn-link btn-sm" @click="favorites.load">찜 다시 불러오기</button></p>
        <div ref="list" class="place-list" :aria-busy="loading">
          <div v-if="!places.length" class="list-empty" :class="{ error }" role="status"><i :class="'bi bi-' + emptyIcon"></i>{{ emptyMessage }}<button v-if="error" class="btn btn-light" @click="synchronize">다시 시도</button></div>
          <div v-for="{ place, distance } in rows" :key="place.no" class="place-item" :class="{ active: selectedNo === place.no }" :data-no="place.no">
            <button type="button" class="place-main" @click="focus(place.no)"><span class="place-thumb"><img v-if="place.firstimage" :src="place.firstimage" alt="" loading="lazy" @error="$event.target.hidden = true"><i :class="'bi bi-' + (ICONS[place.contenttypeid] || 'image')"></i></span><span class="place-info"><strong>{{ place.title }}</strong><span class="place-badge">{{ TYPES[place.contenttypeid] || '기타' }}</span><span v-if="distance !== undefined" class="place-distance"><i class="bi bi-geo"></i>{{ formatKm(distance) }}</span><span class="place-addr">{{ place.addr1 || '주소 정보 없음' }}</span></span></button>
            <div class="place-buttons">
              <FavoriteButton :place="place" />
              <button type="button" class="place-save" :aria-label="place.title + ' 여행계획에 담기'" @click="choosePlan(place)"><i class="bi bi-bookmark-plus"></i>담기</button>
              <button type="button" class="place-more" :aria-label="place.title + ' 상세 정보'" @click="detail = place">상세<i class="bi bi-chevron-right"></i></button>
            </div>
          </div>
          <button v-if="places.length && places.length < total" type="button" class="load-more" :disabled="loadingMore" @click="loadMore">{{ loadingMore ? '불러오는 중…' : moreError ? '다시 시도' : '더 보기' }} <span>{{ moreError || places.length + ' / ' + total.toLocaleString() }}</span></button>
        </div>
      </div></div>
    </div>
  </div></section>
  <AttractionChart :stats="stats" :type="filters.type" :message="statsMessage" />
  <AttractionDetail :place="detail" @close="detail = null" @show-map="showMap" @add-to-plan="choosePlan" />
  <PlanPicker v-if="pendingPlace" :place="pendingPlace" :preferred-id="preferredPlan" @saved="preferredPlan = $event" @close="pendingPlace = null" />
</template>
