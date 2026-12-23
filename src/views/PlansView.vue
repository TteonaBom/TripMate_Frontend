<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import PlanInbox from '../components/plans/PlanInbox.vue'
import PlanPeople from '../components/plans/PlanPeople.vue'
import PlanFields from '../components/plans/PlanFields.vue'
import SharedMemo from '../components/plans/SharedMemo.vue'
import PlanList from '../components/plans/PlanList.vue'
import { planPeriod } from '../services/plans'
import PlanMap from '../components/plans/PlanMap.vue'
import PlanAiNext from '../components/plans/PlanAiNext.vue'
import PlanPicker from '../components/plans/PlanPicker.vue'
import AttractionDetail from '../components/attractions/AttractionDetail.vue'
import { useFavorites } from '../composables/useFavorites'
import { toPlanItem } from '../services/aiRecommend'
import { useTripPlan } from '../composables/useTripPlan'
import { useAuth } from '../stores/auth'
import { formatKm, hasCoordinates } from '../data/attractions'
import { haversine } from '../utils/algorithms'
import { assetUrl } from '../utils/storage'

const route = useRoute()
const router = useRouter()
const { user, openAuth } = useAuth()
const plan = useTripPlan(Number(route.query.planId))
const { state, plans, loadingList, editing, message, messageKind, busy, currentDistance, optimized, savings, routable } = plan
const { myLocation, locating, locationError } = plan
// '최단 경로로 보기': 보기 화면에서 방문 순서·지도를 최단 순서로 보여 준다. 저장된 순서는 바꾸지 않는다.
const previewShortest = ref(false)
const previewing = computed(() => previewShortest.value && !editing.value && optimized.value.order.length === state.items.length)
const shownItems = computed(() => previewing.value ? optimized.value.order.map(i => state.items[i]) : state.items)
// 내 위치 → 화면에 보이는 순서의 첫 장소
const fromMe = computed(() => myLocation.value && shownItems.value.length ? haversine(myLocation.value, shownItems.value[0]) : 0)
const { live, liveDirty } = plan
const courseLock = computed(() => live.locks.COURSE && !live.mine.COURSE ? live.locks.COURSE : null)
const courseBusy = computed(() => busy.value || (live.active && (!live.ready || !!courseLock.value)))
const dragging = ref(null)
const visitList = ref(null)
const dropIndex = ref(null)
const dropAfter = ref(false)
// AI 추천 다음 장소의 기준: 방문 순서에서 이름을 누른 장소. 고르지 않았으면 마지막 장소.
const aiBaseNo = ref(null)
const aiBase = computed(() => state.items.find(item => item.no === aiBaseNo.value) || shownItems.value.at(-1) || null)
function addRecommended(place) {
  // 기준 장소 바로 다음에 넣는다. 담은 장소가 마지막이 되어도 기준이 넘어가지 않게, 담기 전 기준을 고정한다.
  aiBaseNo.value = aiBase.value?.no ?? null
  return plan.add(toPlanItem(place), aiBaseNo.value)
}

// 방문 순서의 '상세': 지역별 관광지와 같은 상세 창을 연다.
useFavorites()
const detail = ref(null)
const pendingPlace = ref(null)
const mapView = ref(null)
function openDetail(item) {
  detail.value = { no: item.no, title: item.title, contenttypeid: item.type, addr1: item.addr, firstimage: item.image, mapy: item.lat, mapx: item.lng }
}
function choosePlan(place) {
  detail.value = null
  pendingPlace.value = place
}
async function showOnMap(no) {
  detail.value = null
  await nextTick()
  mapView.value?.focus(no)
}

watch(() => [state.planId, editing.value], () => { previewShortest.value = false; detail.value = null })
// 목록·상세·작성·수정 화면마다 주소를 따로 두어 브라우저 뒤로 가기가 바로 앞 화면으로 가게 한다.
// 목록 /plans.html, 작성 ?new=1, 상세 ?planId=7, 수정 ?planId=7&edit=1
const screenOf = query => {
  const planId = Number(query.planId) || null
  return { planId, editing: planId ? Boolean(query.edit) : Boolean(query.new) }
}
const queryOf = ({ planId, editing: edit }) => planId ? { planId, ...(edit ? { edit: 1 } : {}) } : edit ? { new: 1 } : {}
const depthOf = ({ planId, editing: edit }) => (planId ? 1 : 0) + (edit ? 1 : 0)
const sameScreen = (a, b) => a.planId === b.planId && a.editing === b.editing
let changingRoute = false // 주소가 먼저 바뀌어 화면을 맞추는 중
watch(() => [state.planId, editing.value], () => {
  const from = screenOf(route.query)
  const to = { planId: state.planId, editing: editing.value }
  if (changingRoute || sameScreen(from, to)) return
  const target = { name: 'plans', query: queryOf(to) }
  // 안쪽 화면으로 들어가면 기록을 쌓고, 저장·취소·삭제로 나오면 끝난 작성 화면을 기록에 남기지 않는다.
  if (depthOf(to) > depthOf(from)) router.push(target)
  else if (router.options.history.state.back === router.resolve(target).fullPath) router.back()
  else router.replace(target)
})
onBeforeRouteUpdate(async to => {
  const target = screenOf(to.query)
  if (sameScreen(target, { planId: state.planId, editing: editing.value })) return true
  changingRoute = true
  try {
    if (!await plan.leaveEditing()) return false
    if (target.planId !== state.planId) {
      await plan.selectPlan(target.planId)
      if (target.planId !== state.planId) return false
    }
    if (target.editing) startEditing()
    return true
  } finally {
    await nextTick()
    changingRoute = false
  }
})
onBeforeRouteLeave(async () => {
  if (busy.value) return false
  if (live.active && (editing.value || liveDirty.value)) return live.flush()
  if (!state.dirty || !state.planId) return true
  if (!window.confirm('변경 사항을 저장하고 이동할까요?')) return false
  await plan.savePlan()
  return !state.dirty
})
function startEditing() {
  plan.beginEditing()
  if (!state.membershipId) nextTick(() => document.getElementById('planTitle')?.focus())
}
// 추천 여행지에서 장소를 담고 오거나 작성 화면으로 되돌아오면(?new=1) 초안으로 편집을 바로 연다.
onMounted(() => { if (screenOf(route.query).editing && !route.query.planId) startEditing() })
// 수정 화면(?planId=7&edit=1)으로 바로 들어오면 계획을 다 읽은 뒤 편집을 연다.
const stopResume = watch([() => state.planId, busy], ([id, loading]) => {
  if (!id || loading) return
  stopResume()
  const screen = screenOf(route.query)
  if (screen.editing && screen.planId === id && !editing.value) startEditing()
})
function browse() {
  router.push({ name: 'attractions', query: { planId: state.planId } })
}
async function setDeparture(index) {
  // 방문 순서의 첫 장소가 지도, 최단 경로 계산, 저장에 쓰이는 출발지다.
  await plan.move(index, 0)
  await nextTick()
  if (visitList.value) {
    visitList.value.scrollTop = 0
    visitList.value.firstElementChild?.focus({ preventScroll: true })
  }
}
function leg(item, index) {
  if (!hasCoordinates(item)) return '위치 정보 없음'
  if (!index && myLocation.value) return '내 위치에서 ' + formatKm(fromMe.value)
  const before = shownItems.value[index - 1]
  if (!index || !hasCoordinates(before)) return item.addr || (index ? '' : '출발지')
  return '이전 장소에서 ' + formatKm(haversine(before, item))
}
function dragStart(event, index) {
  if (!editing.value || courseBusy.value) { event.preventDefault(); return }
  if (live.active) live.begin('COURSE').then(ok => { if (!ok) endDrag() })
  dragging.value = index; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index))
}
function dragOver(event, index) {
  if (dragging.value === null) return
  event.preventDefault(); dropIndex.value = index
  const box = event.currentTarget.getBoundingClientRect()
  dropAfter.value = event.clientY >= box.top + box.height / 2
}
function endDrag() {
  if (dragging.value !== null && live.active) live.end('COURSE')
  dragging.value = null
  dropIndex.value = null
}
function drop(event, index) {
  if (dragging.value === null) return
  event.preventDefault()
  const from = dragging.value
  const to = index + (dropAfter.value ? 1 : 0)
  if (from === to || from + 1 === to) return endDrag()
  dragging.value = null
  dropIndex.value = null
  plan.move(from, to)
}
</script>
<template>
  <header class="page-hero plans-hero" :style="{ backgroundImage: 'url(' + assetUrl('img/hero-apsan.jpg') + ')', backgroundPosition: 'center 12%' }">
    <div class="page-hero-inner">
      <p class="page-hero-eyebrow">TRAVEL PLANS</p>
      <h1>여행계획</h1>
      <p>일정을 정하고, 가고 싶은 장소를 담아 함께 여행 코스를 만들어 보세요.</p>
    </div>
  </header>
  <section class="section plan-section"><div class="container">
    <PlanInbox v-if="!state.planId && !editing && !route.query.planId" @changed="plan.loadList" />
    <PlanPeople v-if="live.active" :key="state.membershipId" :state="state" :live="live" :editing="editing" @left="plan.leavePlan" />
    <div v-if="live.active && live.warning" role="alert" class="alert alert-warning">
      {{ live.warning }}
      <button v-if="live.ready && liveDirty" class="btn btn-sm btn-light" @click="live.retry">다시 저장</button>
      <button class="btn-close float-end" aria-label="닫기" @click="live.warning = ''"></button>
    </div>
    <form v-if="editing" class="plan-panel plan-form" @submit.prevent="plan.savePlan">
      <fieldset :disabled="busy">
        <div class="plan-toolbar"><h2>{{ state.planId ? '여행계획 수정하기' : '새 여행계획 만들기' }}</h2></div>
        <PlanFields :fields="state" :live="live.active ? live : undefined" />
        <div class="plan-form-actions">
          <p v-if="live.active" class="plan-msg" role="status">{{ !live.ready ? '연결 끊김, 저장 대기' : live.memos.hasBackup ? '저장되지 않은 메모가 있어요.' : liveDirty ? '저장 중…' : '저장됨' }}</p>
          <p v-else class="plan-msg" :class="messageKind" role="status">{{ message || (user ? '당일 여행은 시작일과 종료일을 같게 선택해 주세요.' : '로그인하면 여행계획을 저장할 수 있어요.') }}</p>
          <button v-if="!live.active" type="button" class="btn btn-light" @click="plan.cancelEditing">취소</button>
          <button type="submit" class="btn btn-primary" :disabled="!live.active && (!state.startDate || !state.endDate)">
            <i class="bi bi-check-lg"></i>{{ busy ? '처리 중…' : live.active ? '완료' : state.planId ? '변경사항 저장' : '여행계획 만들기' }}
          </button>
        </div>
      </fieldset>
    </form>
    <section v-else-if="state.planId" class="plan-panel plan-detail">
      <button type="button" class="plan-back" :disabled="busy" @click="router.push({ name: 'plans' })"><i class="bi bi-arrow-left"></i>여행계획 목록</button>
      <div class="plan-toolbar">
        <h2>{{ state.title }}</h2>
        <div class="d-flex gap-2">
          <button type="button" class="btn btn-light" :disabled="busy" @click="startEditing"><i class="bi bi-pencil"></i>수정하기</button>
          <button v-if="state.role !== 'MEMBER'" type="button" class="btn btn-light text-danger" :disabled="busy" @click="plan.deletePlan"><i class="bi bi-trash"></i>삭제</button>
        </div>
      </div>
      <div class="plan-facts">
        <span><i class="bi bi-calendar3"></i>{{ planPeriod(state) }}</span>
        <span v-if="state.budget !== ''"><i class="bi bi-wallet2"></i>예상 경비 {{ state.budget.toLocaleString('ko-KR') }}원</span>
      </div>
      <p v-if="state.memo && !live.active" class="plan-note">{{ state.memo }}</p>
      <p v-if="message" class="plan-msg mt-3" :class="messageKind" role="status">{{ message }}</p>
    </section>
    <section v-else class="plan-panel">
      <div class="plan-toolbar">
        <h2>내 여행계획<small v-if="user && !loadingList">{{ plans.length }}개</small></h2>
        <button type="button" class="btn btn-primary" :disabled="busy" @click="startEditing"><i class="bi bi-plus-lg"></i>새 여행계획 만들기</button>
      </div>
      <div v-if="!user" class="plan-empty">
        <p>로그인하면 저장한 여행계획을 볼 수 있어요.</p>
        <button type="button" class="btn btn-light" @click="openAuth('login')">로그인하고 내 계획 보기</button>
      </div>
      <PlanList v-else-if="plans.length" :plans="plans" :busy="busy" @select="plan.selectPlan" />
      <div v-else-if="!busy && !loadingList && messageKind !== 'error'" class="plan-empty">
        <i class="bi bi-calendar-plus"></i>
        <div><h2>아직 여행계획이 없어요</h2><p>여행 이름과 기간을 정하고 가고 싶은 관광지를 담아 보세요.</p></div>
      </div>
      <p v-if="message || busy || loadingList" class="plan-msg mt-3" :class="messageKind" role="status">{{ busy || loadingList ? '여행계획을 불러오는 중이에요.' : message }}</p>
    </section>

    <!-- 보기·수정 화면을 오가도 쓰던 메모가 끊기지 않게 한 자리에 둔다. -->
    <SharedMemo v-if="live.active" :key="state.membershipId" :live="live" :note="live.memos.main" />
    <div v-for="note in live.memos.removed" :key="note.id" class="alert alert-warning" role="alert">
      <label :for="'removed-memo-' + note.id">코스에서 ‘{{ note.title }}’ 장소가 빠졌어요. 저장하지 못한 메모를 복사해 주세요.</label>
      <textarea :id="'removed-memo-' + note.id" class="form-control my-2" readonly :value="note.text" @focus="$event.target.select()"></textarea>
      <button class="btn btn-sm btn-light" type="button" @click="live.memos.removed = live.memos.removed.filter(m => m.id !== note.id)">확인했어요</button>
    </div>
    <p v-if="courseLock" role="status" class="alert alert-light mt-3"><i class="bi bi-lock"></i> {{ courseLock.name }}님이 코스를 수정하고 있어요.</p>
    <div v-if="state.items.length" class="plan-toolbar">
      <h2>여행 코스 <small>{{ state.items.length }}곳</small></h2>
      <button v-if="state.planId && !editing" type="button" class="btn btn-primary" :disabled="busy" @click="browse">
        <i class="bi bi-bookmark-plus"></i>관광지 더 담기
      </button>
    </div>
    <div v-else-if="state.planId && !editing" class="plan-empty">
      <i class="bi bi-map"></i>
      <div><h2>아직 담은 관광지가 없어요</h2><p>지역별 관광지에서 가고 싶은 곳을 골라 보세요.</p></div>
      <button type="button" class="btn btn-primary" :disabled="busy" @click="browse">관광지 담으러 가기<i class="bi bi-arrow-right"></i></button>
    </div>
    <p v-if="state.items.length > 1" class="plan-departure">
      <span><i class="bi bi-flag-fill" aria-hidden="true"></i>출발지</span>
      <strong aria-live="polite">{{ myLocation ? '내 위치' : shownItems[0].title }}</strong>
      <small v-if="myLocation">{{ previewing ? '최단 경로' : '지금 순서' }}의 첫 장소 {{ shownItems[0].title }}까지 {{ formatKm(fromMe) }}</small>
      <small v-else>{{ editing ? '방문 순서에서 원하는 장소의 ‘여기서 출발’을 눌러 보세요.' : '수정하기에서 출발지를 바꿀 수 있어요.' }}</small>
    </p>
    <p v-if="!routable" class="text-secondary">위치 정보가 없는 장소는 지도에 표시되지 않아요. 모든 장소에 좌표가 있어야 최단 경로를 계산할 수 있어요.</p>
    <div v-if="state.items.length >= 2 && routable" class="plan-summary">
      <div class="plan-locate-row"><button type="button" class="plan-locate" :aria-pressed="!!myLocation" :disabled="locating" @click="plan.toggleMyLocation">
        <i class="bi" :class="myLocation ? 'bi-check-circle-fill' : 'bi-crosshair'" aria-hidden="true"></i>{{ locating ? '내 위치 확인 중…' : '내 위치에서 출발' }}
      </button></div>
      <div class="plan-stat"><span>지금 순서로 가면</span><strong>{{ formatKm(currentDistance) }}</strong></div>
      <div class="plan-stat"><span>최단 경로</span><strong>{{ formatKm(optimized.distance) }}</strong></div>
      <div class="plan-stat highlight"><span>줄일 수 있는 거리</span><strong>{{ formatKm(savings) }} <small>({{ currentDistance > 0 ? Math.round(savings / currentDistance * 100) : 0 }}%)</small></strong></div>
      <button v-if="!editing && (savings >= 0.001 || previewShortest)" type="button" class="plan-optimize" :aria-pressed="previewShortest" @click="previewShortest = !previewShortest">
        <i class="bi" :class="previewShortest ? 'bi-arrow-counterclockwise' : 'bi-signpost-split'" aria-hidden="true"></i>{{ previewShortest ? '원래 순서로 보기' : '최단 경로로 보기' }}
      </button>
      <button v-if="editing && savings >= 0.001" type="button" class="plan-optimize" :disabled="courseBusy" @click="plan.optimize"><i class="bi bi-magic"></i>최단 순서로 바꾸기</button>
      <small v-if="locationError" class="plan-method" role="status">{{ locationError }}</small>
      <small v-else-if="myLocation" class="plan-method" role="status">내 위치에서 출발하는 최단 경로예요. 첫 장소는 {{ state.items[optimized.order[0]].title }}({{ formatKm(optimized.toFirst) }})예요.</small>
      <small v-if="previewing" class="plan-method" role="status">방문 순서와 지도를 최단 경로 순서로 보여 주고 있어요. 저장된 순서는 그대로예요.</small>
      <small v-if="optimized.method === 'bitmask-dp'" class="plan-method">비트마스크 DP로 계산한 정확한 최단 경로</small>
      <small v-else-if="optimized.method !== 'trivial'" class="plan-method">최근접 이웃 + 2-opt로 계산한 근사 최단 경로 (12곳 초과)</small>
    </div>
    <div v-if="state.items.length" class="row g-4">
      <div class="col-lg-5"><div class="list-card plan-card">
        <div class="list-card-head"><strong>방문 순서 <small v-if="editing" class="plan-hint">끌어서 순서 변경</small><small v-else-if="previewing" class="plan-hint">최단 경로로 보는 중</small></strong><span>{{ state.items.length }}곳<button v-if="editing" type="button" class="plan-clear" :disabled="courseBusy" @click="plan.clear">비우기</button></span></div>
        <ol ref="visitList" class="plan-list">
          <li v-for="(item, index) in shownItems" :key="item.placeMemo ? 'memo-' + item.placeMemo.id : item.no" class="plan-item" :tabindex="index === 0 ? -1 : undefined" :class="{ 'ai-base': aiBase?.no === item.no, dragging: dragging === index, 'drop-before': dropIndex === index && !dropAfter, 'drop-after': dropIndex === index && dropAfter }" @dragover="dragOver($event, index)" @drop="drop($event, index)">
            <div class="plan-place-row" :draggable="editing && !courseBusy" @dragstart="dragStart($event, index)" @dragend="endDrag">
              <i v-if="editing" class="bi bi-grip-vertical plan-grip" aria-hidden="true"></i><span class="plan-no" :class="{ start: index === 0 }">{{ index ? index + 1 : '출발' }}</span>
              <span class="place-info">
                <strong><button type="button" class="plan-pick" :aria-pressed="aiBase?.no === item.no" :title="item.title + ' 다음 장소 AI 추천 보기'" @click="aiBaseNo = item.no">{{ item.title }}</button></strong>
                <span class="place-addr">{{ leg(item, index) }}</span>
                <button v-if="editing && index > 0" type="button" class="plan-start-here" :disabled="courseBusy"
                  :aria-label="item.title + '에서 출발'" @click="setDeparture(index)">
                  <i class="bi bi-flag" aria-hidden="true"></i>여기서 출발
                </button>
              </span>
              <button type="button" class="place-more plan-more" :aria-label="item.title + ' 상세 정보'" @click="openDetail(item)">상세<i class="bi bi-chevron-right" aria-hidden="true"></i></button>
              <span v-if="editing" class="plan-actions"><button type="button" :disabled="courseBusy || !index" :aria-label="item.title + ' 앞으로'" @click="plan.move(index, index - 1)"><i class="bi bi-chevron-up"></i></button><button type="button" :disabled="courseBusy || index === state.items.length - 1" :aria-label="item.title + ' 뒤로'" @click="plan.move(index, index + 2)"><i class="bi bi-chevron-down"></i></button><button type="button" data-remove :disabled="courseBusy" :aria-label="item.title + ' 계획에서 빼기'" @click="plan.remove(item.no)"><i class="bi bi-x-lg"></i></button></span>
            </div>
            <SharedMemo v-if="live.active && item.placeMemo && live.memos.places[item.placeMemo.id]"
              :live="live" :note="live.memos.places[item.placeMemo.id]" />
          </li>
        </ol>
      </div></div>
      <div class="col-lg-7"><PlanMap ref="mapView" :items="shownItems" :origin="myLocation" /></div>
    </div>
    <PlanAiNext v-if="state.items.length" :base="aiBase" :items="state.items" :user="user" :disabled="editing ? courseBusy : busy"
      @add="addRecommended" @login="openAuth('login')" />
  </div></section>
  <AttractionDetail :place="detail" @close="detail = null" @show-map="showOnMap" @add-to-plan="choosePlan" />
  <PlanPicker v-if="pendingPlace" :place="pendingPlace" @close="pendingPlace = null" />
</template>
