<script setup>
import { nextTick, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import PlanFields from '../components/plans/PlanFields.vue'
import PlanList from '../components/plans/PlanList.vue'
import { planPeriod } from '../services/plans'
import PlanMap from '../components/plans/PlanMap.vue'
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
const dragging = ref(null)
const visitList = ref(null)
const dropIndex = ref(null)
const dropAfter = ref(false)

watch(() => state.planId, id => {
  if (Number(route.query.planId) !== id) router.replace({ name: 'plans', query: id ? { planId: id } : {} })
})
onBeforeRouteUpdate(to => {
  const id = Number(to.query.planId) || null
  if (id !== state.planId) return plan.selectPlan(id)
})
onBeforeRouteLeave(async () => {
  if (busy.value) return false
  if (!state.dirty || !state.planId) return true
  if (!window.confirm('변경 사항을 저장하고 이동할까요?')) return false
  await plan.savePlan()
  return !state.dirty
})
function startEditing() {
  plan.beginEditing()
  nextTick(() => document.getElementById('planTitle')?.focus())
}
// 추천 여행지 페이지에서 코스·장소를 담고 오면(?draft=1) 담은 초안으로 새 계획 편집을 바로 연다.
onMounted(() => {
  if (!route.query.draft) return
  router.replace({ name: 'plans', query: {} })
  if (!state.planId) startEditing()
})
function browse() {
  router.push({ name: 'attractions', query: { planId: state.planId } })
}
async function setDeparture(index) {
  // 방문 순서의 첫 장소가 지도, 최단 경로 계산, 저장에 쓰이는 출발지다.
  plan.move(index, 0)
  await nextTick()
  if (visitList.value) {
    visitList.value.scrollTop = 0
    visitList.value.firstElementChild?.focus({ preventScroll: true })
  }
}
function leg(item, index) {
  if (!hasCoordinates(item)) return '위치 정보 없음'
  if (!index || !hasCoordinates(state.items[index - 1])) return item.addr || (index ? '' : '출발지')
  return '이전 장소에서 ' + formatKm(haversine(state.items[index - 1], item))
}
function dragStart(event, index) {
  if (!editing.value || busy.value) return
  dragging.value = index; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index))
}
function dragOver(event, index) {
  if (dragging.value === null) return
  event.preventDefault(); dropIndex.value = index
  const box = event.currentTarget.getBoundingClientRect()
  dropAfter.value = event.clientY >= box.top + box.height / 2
}
function endDrag() { dragging.value = null; dropIndex.value = null }
function drop(event, index) {
  if (dragging.value === null) return
  event.preventDefault()
  plan.move(dragging.value, index + (dropAfter.value ? 1 : 0)); endDrag()
}
</script>
<template>
  <header class="page-hero plans-hero" :style="{ backgroundImage: 'url(' + assetUrl('img/busan.webp') + ')' }">
    <div class="page-hero-inner">
      <p class="page-hero-eyebrow">TRAVEL PLANS</p>
      <h1>여행계획</h1>
      <p>일정을 정하고, 가고 싶은 장소를 담아 나만의 코스를 만들어 보세요.</p>
    </div>
  </header>
  <section class="section plan-section"><div class="container">
    <form v-if="editing" class="plan-panel plan-form" @submit.prevent="plan.savePlan">
      <fieldset :disabled="busy">
        <div class="plan-toolbar"><h2>{{ state.planId ? '여행계획 수정하기' : '새 여행계획 만들기' }}</h2></div>
        <PlanFields :fields="state" />
        <div class="plan-form-actions">
          <p class="plan-msg" :class="messageKind" role="status">{{ message || (user ? '당일 여행은 시작일과 종료일을 같게 선택해 주세요.' : '로그인하면 여행계획을 저장할 수 있어요.') }}</p>
          <button type="button" class="btn btn-light" @click="plan.cancelEditing">취소</button>
          <button type="submit" class="btn btn-primary" :disabled="!state.startDate || !state.endDate">
            <i class="bi bi-check-lg"></i>{{ busy ? '처리 중…' : state.planId ? '변경사항 저장' : '여행계획 만들기' }}
          </button>
        </div>
      </fieldset>
    </form>
    <section v-else-if="state.planId" class="plan-panel plan-detail">
      <button type="button" class="plan-back" :disabled="busy" @click="plan.selectPlan(null)"><i class="bi bi-arrow-left"></i>여행계획 목록</button>
      <div class="plan-toolbar">
        <h2>{{ state.title }}</h2>
        <div class="d-flex gap-2">
          <button type="button" class="btn btn-light" :disabled="busy" @click="startEditing"><i class="bi bi-pencil"></i>수정하기</button>
          <button type="button" class="btn btn-light text-danger" :disabled="busy" @click="plan.deletePlan"><i class="bi bi-trash"></i>삭제</button>
        </div>
      </div>
      <div class="plan-facts">
        <span><i class="bi bi-calendar3"></i>{{ planPeriod(state) }}</span>
        <span v-if="state.budget !== ''"><i class="bi bi-wallet2"></i>예상 경비 {{ state.budget.toLocaleString('ko-KR') }}원</span>
      </div>
      <p v-if="state.memo" class="plan-note">{{ state.memo }}</p>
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
      <strong aria-live="polite">{{ state.items[0].title }}</strong>
      <small>{{ editing ? '방문 순서에서 원하는 장소의 ‘여기서 출발’을 눌러 보세요.' : '수정하기에서 출발지를 바꿀 수 있어요.' }}</small>
    </p>
    <p v-if="!routable" class="text-secondary">위치 정보가 없는 장소는 지도에 표시되지 않아요. 모든 장소에 좌표가 있어야 최단 경로를 계산할 수 있어요.</p>
    <div v-if="state.items.length >= 2 && routable" class="plan-summary">
      <div class="plan-stat"><span>지금 순서로 가면</span><strong>{{ formatKm(currentDistance) }}</strong></div>
      <div class="plan-stat"><span>최단 경로</span><strong>{{ formatKm(optimized.distance) }}</strong></div>
      <div class="plan-stat highlight"><span>줄일 수 있는 거리</span><strong>{{ formatKm(savings) }} <small>({{ currentDistance > 0 ? Math.round(savings / currentDistance * 100) : 0 }}%)</small></strong></div>
      <button v-if="editing && savings >= 0.001" type="button" class="plan-optimize" :disabled="busy" @click="plan.optimize"><i class="bi bi-magic"></i>최단 순서로 바꾸기</button>
      <small v-if="optimized.method === 'bitmask-dp'" class="plan-method">비트마스크 DP로 계산한 정확한 최단 경로</small>
      <small v-else-if="optimized.method !== 'trivial'" class="plan-method">최근접 이웃 + 2-opt로 계산한 근사 최단 경로 (12곳 초과)</small>
    </div>
    <div v-if="state.items.length" class="row g-4">
      <div class="col-lg-5"><div class="list-card plan-card">
        <div class="list-card-head"><strong>방문 순서 <small v-if="editing" class="plan-hint">끌어서 순서 변경</small></strong><span>{{ state.items.length }}곳<button v-if="editing" type="button" class="plan-clear" :disabled="busy" @click="plan.clear">비우기</button></span></div>
        <ol ref="visitList" class="plan-list">
          <li v-for="(item, index) in state.items" :key="item.no" class="plan-item" :tabindex="index === 0 ? -1 : undefined" :draggable="editing && !busy" :class="{ dragging: dragging === index, 'drop-before': dropIndex === index && !dropAfter, 'drop-after': dropIndex === index && dropAfter }" @dragstart="dragStart($event, index)" @dragover="dragOver($event, index)" @drop="drop($event, index)" @dragend="endDrag">
            <i v-if="editing" class="bi bi-grip-vertical plan-grip" aria-hidden="true"></i><span class="plan-no" :class="{ start: index === 0 }">{{ index ? index + 1 : '출발' }}</span>
            <span class="place-info">
              <strong>{{ item.title }}</strong>
              <span class="place-addr">{{ leg(item, index) }}</span>
              <button v-if="editing && index > 0" type="button" class="plan-start-here" :disabled="busy"
                :aria-label="item.title + '에서 출발'" @click="setDeparture(index)">
                <i class="bi bi-flag" aria-hidden="true"></i>여기서 출발
              </button>
            </span>
            <span v-if="editing" class="plan-actions"><button type="button" :disabled="busy || !index" :aria-label="item.title + ' 앞으로'" @click="plan.move(index, index - 1)"><i class="bi bi-chevron-up"></i></button><button type="button" :disabled="busy || index === state.items.length - 1" :aria-label="item.title + ' 뒤로'" @click="plan.move(index, index + 2)"><i class="bi bi-chevron-down"></i></button><button type="button" :disabled="busy" :aria-label="item.title + ' 계획에서 빼기'" @click="plan.remove(item.no)"><i class="bi bi-x-lg"></i></button></span>
          </li>
        </ol>
      </div></div>
      <div class="col-lg-7"><PlanMap :items="state.items" /></div>
    </div>
  </div></section>
</template>
