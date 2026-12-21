<script setup>
import { ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import PlanFields from '../components/plans/PlanFields.vue'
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
const { state, plans, message, messageKind, busy, currentDistance, optimized, savings, routable } = plan
const dragging = ref(null)
const dropIndex = ref(null)
const dropAfter = ref(false)

watch(() => state.planId, id => {
  if (Number(route.query.planId) !== id) router.replace({ name: 'plans', query: id ? { planId: id } : {} })
})
onBeforeRouteLeave(async () => {
  if (busy.value) return false
  if (!state.dirty || !state.planId) return true
  if (!window.confirm('변경 사항을 저장하고 이동할까요?')) return false
  await plan.savePlan()
  return !state.dirty
})
async function select(event) {
  await plan.selectPlan(event.target.value)
  event.target.value = state.planId || ''
}
async function browse() {
  if (state.dirty) await plan.savePlan()
  if (state.planId && !state.dirty) router.push({ name: 'attractions', query: { planId: state.planId } })
}
function leg(item, index) {
  if (!hasCoordinates(item)) return '위치 정보 없음'
  if (!index || !hasCoordinates(state.items[index - 1])) return item.addr || (index ? '' : '출발지')
  return '이전 장소에서 ' + formatKm(haversine(state.items[index - 1], item))
}
function dragStart(event, index) { dragging.value = index; event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', String(index)) }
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
    <form class="plan-form" @submit.prevent="plan.savePlan">
      <fieldset :disabled="busy">
        <div class="plan-toolbar">
          <h2>{{ state.planId ? '내 여행계획' : '새 여행계획' }}</h2>
          <div v-if="user && plans.length" class="plan-switch">
            <select id="planSelect" class="form-select" aria-label="저장한 여행계획" :value="state.planId || ''" @change="select">
              <option value="">새 여행계획</option>
              <option v-for="item in plans" :key="item.planId" :value="item.planId">
                {{ item.title }} · {{ item.placeCount }}곳{{ item.startDate ? ' · ' + item.startDate : '' }}
              </option>
            </select>
            <button type="button" class="btn btn-light" @click="plan.selectPlan('')"><i class="bi bi-plus-lg"></i>새 계획</button>
          </div>
          <button v-if="!user" type="button" class="btn btn-light" @click="openAuth('login')">로그인하고 내 계획 보기</button>
        </div>
        <PlanFields :fields="state" />
        <div class="plan-form-actions">
          <p class="plan-msg" :class="messageKind" role="status">{{ message || (user ? '장소는 계획을 만든 뒤에 담을 수 있어요.' : '로그인하면 여행계획을 저장할 수 있어요.') }}</p>
          <button v-if="state.planId" type="button" class="btn btn-light text-danger" @click="plan.deletePlan"><i class="bi bi-trash"></i>삭제</button>
          <button type="submit" class="btn btn-primary"><i class="bi bi-check-lg"></i>{{ busy ? '처리 중…' : state.planId ? '변경사항 저장' : '여행계획 만들기' }}</button>
        </div>
      </fieldset>
    </form>

    <div v-if="state.items.length" class="plan-toolbar">
      <h2>여행 코스 <small>{{ state.items.length }}곳</small></h2>
      <button v-if="state.planId" type="button" class="btn btn-primary" :disabled="busy" @click="browse">
        <i class="bi bi-bookmark-plus"></i>{{ state.dirty ? '저장하고 관광지 담기' : '관광지 더 담기' }}
      </button>
    </div>
    <div v-else-if="state.planId" class="plan-empty">
      <i class="bi bi-map"></i>
      <div><h2>아직 담은 관광지가 없어요</h2><p>지역별 관광지에서 가고 싶은 곳을 골라 보세요.</p></div>
      <button type="button" class="btn btn-primary" :disabled="busy" @click="browse">{{ state.dirty ? '저장하고 관광지 담기' : '관광지 담으러 가기' }}<i class="bi bi-arrow-right"></i></button>
    </div>
    <p v-if="!routable" class="text-secondary">위치 정보가 없는 장소는 지도에 표시되지 않아요. 모든 장소에 좌표가 있어야 최단 경로를 계산할 수 있어요.</p>
    <div v-if="state.items.length >= 2 && routable" class="plan-summary">
      <div class="plan-stat"><span>지금 순서로 가면</span><strong>{{ formatKm(currentDistance) }}</strong></div>
      <div class="plan-stat"><span>최단 경로</span><strong>{{ formatKm(optimized.distance) }}</strong></div>
      <div class="plan-stat highlight"><span>줄일 수 있는 거리</span><strong>{{ formatKm(savings) }} <small>({{ currentDistance > 0 ? Math.round(savings / currentDistance * 100) : 0 }}%)</small></strong></div>
      <div class="plan-method"><span v-if="optimized.method === 'bitmask-dp'"><i class="bi bi-cpu"></i>비트마스크 DP로 계산한 <b>정확한 최단 경로</b></span><span v-else-if="optimized.method !== 'trivial'"><i class="bi bi-cpu"></i>최근접 이웃 + 2-opt로 계산한 <b>근사 최단 경로</b> (12곳 초과)</span><button v-if="savings >= 0.001" type="button" class="plan-optimize" :disabled="busy" @click="plan.optimize"><i class="bi bi-magic"></i>최단 순서로 바꾸기</button></div>
    </div>
    <div v-if="state.items.length" class="row g-4">
      <div class="col-lg-5"><div class="list-card plan-card">
        <div class="list-card-head"><strong>방문 순서 <small class="plan-hint">끌어서 순서 변경</small></strong><span>{{ state.items.length }}곳<button v-if="state.items.length" type="button" class="plan-clear" :disabled="busy" @click="plan.clear">비우기</button></span></div>
        <ol class="plan-list">
          <li v-for="(item, index) in state.items" :key="item.no" class="plan-item" :draggable="!busy" :class="{ dragging: dragging === index, 'drop-before': dropIndex === index && !dropAfter, 'drop-after': dropIndex === index && dropAfter }" @dragstart="dragStart($event, index)" @dragover="dragOver($event, index)" @drop="drop($event, index)" @dragend="endDrag">
            <i class="bi bi-grip-vertical plan-grip" aria-hidden="true"></i><span class="plan-no" :class="{ start: index === 0 }">{{ index ? index + 1 : '출발' }}</span>
            <span class="place-info"><strong>{{ item.title }}</strong><span class="place-addr">{{ leg(item, index) }}</span></span>
            <span class="plan-actions"><button type="button" :disabled="busy || !index" :aria-label="item.title + ' 앞으로'" @click="plan.move(index, index - 1)"><i class="bi bi-chevron-up"></i></button><button type="button" :disabled="busy || index === state.items.length - 1" :aria-label="item.title + ' 뒤로'" @click="plan.move(index, index + 2)"><i class="bi bi-chevron-down"></i></button><button type="button" :disabled="busy" :aria-label="item.title + ' 계획에서 빼기'" @click="plan.remove(item.no)"><i class="bi bi-x-lg"></i></button></span>
          </li>
        </ol>
      </div></div>
      <div class="col-lg-7"><PlanMap :items="state.items" /></div>
    </div>
  </div></section>
</template>
