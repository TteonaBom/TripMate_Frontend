<script setup>
import { computed, onDeactivated, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuth } from '../../stores/auth'
import { recommendations } from '../../data/recommendations'
import { assetUrl } from '../../utils/storage'
import { CATEGORIES, addToPlanDraft, collectCourse, deleteCourse, courseSource, listCourseChannels, listCourses, newPlanDraft, planItems } from '../../services/youtube'
import RegionGames from '../game/RegionGames.vue'
import ChannelAdmin from './ChannelAdmin.vue'
import PlanPicker from '../plans/PlanPicker.vue'

const PLACE_PREVIEW = 4
const router = useRouter()
const { user, openAuth } = useAuth()
const emptyTab = () => ({ loaded: false, loading: false, error: '', revision: 0, channels: [], channelId: '', items: [], total: 0, page: 1 })

const method = ref('tripmate')
const tab = ref('YOUTUBER')
const videoTabs = reactive({ YOUTUBER: emptyTab(), VARIETY: emptyTab() })
const notice = ref('')
const expanded = reactive({})
const videoUrl = ref('')
const collecting = ref(false)
const collectError = ref('')
const current = computed(() => videoTabs[tab.value])
const isAdmin = computed(() => user.value?.role === 'ADMIN')

function chooseMethod(key) {
  method.value = key
  if (key === 'youtube') openTab(tab.value)
}
function openTab(key) {
  tab.value = key; notice.value = ''; collectError.value = ''
  if (!current.value.loaded && !current.value.loading) load(key)
}
/** 채널 버튼과 첫 쪽을 다시 읽는다. more 면 다음 쪽을 이어 붙인다. */
async function load(key, more = false) {
  const state = videoTabs[key]
  const token = ++state.revision
  state.loading = true; state.error = ''
  try {
    const page = more ? state.page + 1 : 1
    const [channels, result] = await Promise.all([
      more ? state.channels : listCourseChannels(key),
      listCourses(key, { channelId: state.channelId, page }),
    ])
    if (token !== state.revision) return
    Object.assign(state, { loaded: true, channels, page, total: result.total, items: more ? [...state.items, ...result.items] : result.items })
  } catch (failure) {
    if (token === state.revision) state.error = failure.message
  } finally {
    if (token === state.revision) state.loading = false
  }
}
function selectChannel(channelId) {
  if (current.value.channelId === channelId) return
  current.value.channelId = channelId
  load(tab.value)
}

const matchedCount = course => planItems(course.places).length
const visiblePlaces = course => expanded[course.courseId] ? course.places : course.places.slice(0, PLACE_PREVIEW)

/** 담으려는 장소와 쓰던 새 계획 초안. 값이 있으면 어느 계획에 담을지 고르는 창을 연다. */
const picking = ref(null)
const preferredPlan = ref()

/** "코스 전체 담기"·"+ 담기": 기존 계획과 새 계획 중에서 고른다. 고를 계획이 없는 비회원은 바로 새 계획 초안에 담는다. */
function addPlaces(places) {
  const items = planItems(places)
  if (!items.length) return
  notice.value = ''
  const draft = newPlanDraft(user.value?.id)
  if (user.value || draft) picking.value = { items, draft }
  else addToDraft(items, true)
}
/** 새 계획 초안에 담고 여행계획 작성 화면으로 이동한다. fresh 면 쓰던 초안 대신 빈 계획에서 시작한다. */
function addToDraft(items, fresh) {
  picking.value = null
  const result = addToPlanDraft(items, { userId: user.value?.id, fresh })
  if (!result) return
  if (!result.added) {
    notice.value = result.overflow ? '여행계획에는 최대 20곳까지 담을 수 있어요.' : '이미 여행계획 초안에 담긴 장소예요.'
    return
  }
  router.push({ name: 'plans', query: { new: '1' } })
}
// 이 페이지는 뒤로 가기로 돌아올 때를 위해 유지되므로(App.vue KeepAlive), 떠날 때 창을 닫는다.
onDeactivated(() => { picking.value = null; notice.value = '' })

/** 관리자: 잘못 수집된 코스 삭제 */
async function removeCourse(course) {
  if (!window.confirm(`'${course.title}' 코스를 삭제할까요?\n채널 수집을 다시 해도 들어오지 않아요. (영상 주소로 다시 추가하면 되살아나요)`)) return
  notice.value = ''
  try {
    await deleteCourse(course.courseId)
    notice.value = '코스를 삭제했어요.'
    await load(tab.value)
  } catch (failure) {
    if (failure.status === 401) openAuth('login', '로그인이 만료되었습니다. 다시 로그인해 주세요.')
    else notice.value = failure.message
  }
}

async function collect() {
  collectError.value = ''
  if (!user.value) { openAuth('login', '영상 코스를 추가하려면 로그인해 주세요.'); return }
  if (!videoUrl.value.trim()) { collectError.value = '유튜브 영상 주소를 입력해 주세요.'; return }
  const category = tab.value
  collecting.value = true
  try {
    await collectCourse(videoUrl.value.trim(), category)
    videoUrl.value = ''
    await load(category)
  } catch (failure) {
    if (failure.status === 401) openAuth('login', '로그인이 만료되었습니다. 다시 로그인해 주세요.')
    else collectError.value = failure.message
  } finally {
    collecting.value = false
  }
}
</script>

<template>
  <section id="recommend" class="section reco-section">
    <div class="container">

      <div class="reco-methods" role="group" aria-label="추천 방식">
        <button type="button" class="reco-method" :class="{ active: method === 'game' }" :aria-pressed="method === 'game'" @click="chooseMethod('game')"><strong>🎯 게임</strong><span>룰렛·다트로 여행지 정하기</span></button>
        <button type="button" class="reco-method" :class="{ active: method === 'youtube' }" :aria-pressed="method === 'youtube'" @click="chooseMethod('youtube')"><strong><i class="bi bi-play-fill"></i> 유튜브</strong><span>영상에 나온 코스</span></button>
        <button type="button" class="reco-method" :class="{ active: method === 'tripmate' }" :aria-pressed="method === 'tripmate'" @click="chooseMethod('tripmate')"><strong>⭐ TripMate</strong><span>TripMate 추천 여행지</span></button>
      </div>

      <RegionGames v-if="method === 'game'" />
      <div v-else-if="method === 'tripmate'" class="reco-grid">
        <RouterLink v-for="place in recommendations" :key="place.image" class="reco-card" :to="{ name: 'attractions', query: { area: place.area } }">
          <img :src="assetUrl('img/' + place.image + '.webp')" :alt="place.alt" loading="lazy">
          <span class="reco-card-body"><strong>{{ place.title }}</strong><span>{{ place.description }}</span></span>
        </RouterLink>
      </div>

      <template v-else>
        <div class="reco-tabs" role="tablist" aria-label="유튜브 분류">
          <button v-for="(label, key) in CATEGORIES" :id="'video-tab-' + key" :key="key" type="button" role="tab"
            aria-controls="video-courses" :aria-selected="tab === key" :class="{ active: tab === key }" @click="openTab(key)">{{ label }}</button>
        </div>
        <p v-if="notice" class="reco-notice" role="status">{{ notice }}</p>
        <div id="video-courses" role="tabpanel" :aria-labelledby="'video-tab-' + tab">
          <div v-if="current.channels.length" class="reco-channels" role="group" aria-label="채널">
            <button type="button" :class="{ active: !current.channelId }" :aria-pressed="!current.channelId" @click="selectChannel('')">전체</button>
            <button v-for="channel in current.channels" :key="channel.channelId" type="button" :class="{ active: current.channelId === channel.channelId }" :aria-pressed="current.channelId === channel.channelId" @click="selectChannel(channel.channelId)">{{ channel.title }}<small>{{ channel.courseCount }}</small></button>
          </div>

          <p v-if="current.error" class="text-danger" role="alert">{{ current.error }}</p>
          <p v-else-if="current.loading && !current.items.length" class="reco-empty">코스를 불러오는 중…</p>
          <p v-else-if="!current.items.length" class="reco-empty"><i class="bi bi-camera-video"></i>아직 {{ CATEGORIES[tab] }} 코스가 없어요.</p>
          <template v-else>
            <div class="reco-grid">
              <article v-for="course in current.items" :key="course.courseId" class="course-card">
                <button v-if="isAdmin" type="button" class="course-delete" :aria-label="course.title + ' 코스 삭제'" title="코스 삭제 (관리자)" @click="removeCourse(course)"><i class="bi bi-trash"></i></button>
                <a class="course-thumb" :href="course.url" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true">
                  <img v-if="course.thumbnailUrl" :src="course.thumbnailUrl" alt="" loading="lazy">
                </a>
                <div class="course-body">
                  <h3>{{ course.title }}</h3>
                  <p class="course-source">출처: {{ courseSource(course) }}</p>
                  <a class="course-video" :href="course.url" target="_blank" rel="noopener noreferrer"><i class="bi bi-play-fill"></i>영상 보기</a>
                  <ul class="course-places">
                    <li v-for="place in visiblePlaces(course)" :key="place.visitOrder">
                      <span class="course-place-name">{{ place.attraction?.title || place.placeName }}</span>
                      <button v-if="place.attraction" type="button" class="course-add" :aria-label="place.attraction.title + ' 담기'" @click="addPlaces([place])">+ 담기</button>
                      <span v-else class="course-nomatch" title="관광지 정보와 연결되지 않아 담을 수 없어요">정보 없음</span>
                    </li>
                    <li v-if="course.places.length > PLACE_PREVIEW && !expanded[course.courseId]"><button type="button" class="course-more" @click="expanded[course.courseId] = true">… 외 {{ course.places.length - PLACE_PREVIEW }}곳 더 보기</button></li>
                    <li v-if="!course.places.length" class="course-nomatch">영상에서 장소를 찾지 못했어요.</li>
                  </ul>
                  <button type="button" class="btn course-all" :disabled="!matchedCount(course)" @click="addPlaces(course.places)">코스 전체 담기</button>
                </div>
              </article>
            </div>
            <div v-if="current.items.length < current.total" class="text-center mt-4">
              <button type="button" class="btn btn-outline-dark reco-more" :disabled="current.loading" @click="load(tab, true)">{{ current.loading ? '불러오는 중…' : `코스 더 보기 (${current.items.length}/${current.total})` }}</button>
            </div>
          </template>

          <form v-if="user" class="course-collect" @submit.prevent="collect">
            <label :for="'collect-' + tab"><i class="bi bi-plus-circle"></i>{{ CATEGORIES[tab] }} 영상 주소로 코스 추가</label>
            <div class="course-collect-row">
              <input :id="'collect-' + tab" v-model="videoUrl" class="form-control" type="text" inputmode="url" placeholder="https://www.youtube.com/watch?v=..." :disabled="collecting">
              <button class="btn btn-dark" :disabled="collecting">{{ collecting ? '추가하는 중…' : '추가' }}</button>
            </div>
            <p v-if="collectError" class="text-danger mb-0" role="alert">{{ collectError }}</p>
          </form>
          <ChannelAdmin v-if="isAdmin" :key="tab" :category="tab" @collected="load(tab)" />
        </div>
      </template>
    </div>
    <PlanPicker v-if="picking" :places="picking.items" :draft="picking.draft" :preferred-id="preferredPlan" @saved="preferredPlan = $event" @draft="addToDraft(picking.items, $event)" @close="picking = null" />
  </section>
</template>
