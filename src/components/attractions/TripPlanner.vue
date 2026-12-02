<script setup>
import { ref } from 'vue'
import PlanMap from './PlanMap.vue'
import { useAuth } from '../../stores/auth'
import { formatKm } from '../../data/attractions'
import { haversine } from '../../utils/algorithms'

const props = defineProps({ plan: { type: Object, required: true } })
const { user } = useAuth()
const { state, plans, message, messageKind, busy, currentDistance, optimized, savings } = props.plan
const dragging = ref(null)
const dropIndex = ref(null)
const dropAfter = ref(false)
async function select(event) { await props.plan.selectPlan(event.target.value); event.target.value = state.planId || '' }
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
  props.plan.move(dragging.value, index + (dropAfter.value ? 1 : 0)); endDrag()
}
</script>
<template>
  <section id="planSection" class="section plan-section"><div class="container">
    <div class="section-head"><h2 class="section-title">내 여행 계획</h2><p>담은 장소를 끌어서 방문 순서를 정하고, 일정·경비와 함께 저장해 두세요.</p></div>
    <form class="plan-form" @submit.prevent="plan.savePlan">
      <fieldset :disabled="busy">
        <div class="plan-form-top">
          <div class="plan-pick" :class="{ 'd-none': !user }"><label class="filter-label" for="planSelect"><i class="bi bi-journal-bookmark"></i>저장한 계획</label><select id="planSelect" class="form-select" :value="state.planId || ''" @change="select"><option value="">새 계획</option><option v-for="item in plans" :key="item.planId" :value="item.planId">{{ item.title }} ({{ item.placeCount }}곳{{ item.startDate ? ' · ' + item.startDate : '' }})</option></select></div>
          <div class="plan-title"><label class="filter-label" for="planTitle"><i class="bi bi-pencil"></i>계획 이름</label><input id="planTitle" v-model="state.title" class="form-control" maxlength="50" placeholder="예: 부산 2박 3일"></div>
          <div class="plan-dates"><label class="filter-label" for="planStart"><i class="bi bi-calendar-event"></i>여행 기간</label><div class="plan-date-row"><input id="planStart" v-model="state.startDate" type="date" class="form-control" aria-label="여행 시작일"><span>~</span><input v-model="state.endDate" type="date" class="form-control" aria-label="여행 종료일"></div></div>
          <div class="plan-budget"><label class="filter-label" for="planBudget"><i class="bi bi-wallet2"></i>예상 경비 (원)</label><input id="planBudget" v-model="state.budget" type="number" class="form-control" min="0" max="1000000000" step="1000" placeholder="300000"></div>
        </div>
        <label class="filter-label" for="planMemo"><i class="bi bi-card-text"></i>상세 계획 · 메모</label><textarea id="planMemo" v-model="state.memo" class="form-control" rows="2" maxlength="1000" placeholder="교통편, 숙소 예약, 준비물 등을 적어 두세요."></textarea>
        <div class="plan-form-actions"><p class="plan-msg" :class="messageKind" role="status">{{ message }}</p><button type="button" class="btn btn-light" @click="plan.selectPlan('')"><i class="bi bi-plus-lg"></i>새 계획</button><button v-if="state.planId" type="button" class="btn btn-light text-danger" @click="plan.deletePlan"><i class="bi bi-trash"></i>삭제</button><button type="submit" class="btn btn-primary"><i class="bi bi-cloud-arrow-up"></i>{{ busy ? '처리 중…' : '저장' }}</button></div>
      </fieldset>
    </form>
    <div v-if="state.items.length >= 2" class="plan-summary">
      <div class="plan-stat"><span>지금 순서로 가면</span><strong>{{ formatKm(currentDistance) }}</strong></div>
      <div class="plan-stat"><span>최단 경로</span><strong>{{ formatKm(optimized.distance) }}</strong></div>
      <div class="plan-stat highlight"><span>줄일 수 있는 거리</span><strong>{{ formatKm(savings) }} <small>({{ currentDistance > 0 ? Math.round(savings / currentDistance * 100) : 0 }}%)</small></strong></div>
      <div class="plan-method"><span v-if="optimized.method === 'bitmask-dp'"><i class="bi bi-cpu"></i>비트마스크 DP로 계산한 <b>정확한 최단 경로</b></span><span v-else-if="optimized.method !== 'trivial'"><i class="bi bi-cpu"></i>최근접 이웃 + 2-opt로 계산한 <b>근사 최단 경로</b> (12곳 초과)</span><button v-if="savings >= 0.001" type="button" class="plan-optimize" :disabled="busy" @click="plan.optimize"><i class="bi bi-magic"></i>최단 순서로 바꾸기</button></div>
    </div>
    <div class="row g-4">
      <div class="col-lg-5"><div class="list-card plan-card">
        <div class="list-card-head"><strong>방문 순서 <small class="plan-hint">끌어서 순서 변경</small></strong><span>{{ state.items.length }}곳<button v-if="state.items.length" type="button" class="plan-clear" :disabled="busy" @click="plan.clear">비우기</button></span></div>
        <ol class="plan-list">
          <li v-if="!state.items.length" class="list-empty"><i class="bi bi-bookmark-plus"></i>관광지 상세 정보나 지도 팝업에서<br>'여행 계획에 담기'를 눌러 보세요.</li>
          <li v-for="(item, index) in state.items" :key="item.no" class="plan-item" :draggable="!busy" :class="{ dragging: dragging === index, 'drop-before': dropIndex === index && !dropAfter, 'drop-after': dropIndex === index && dropAfter }" @dragstart="dragStart($event, index)" @dragover="dragOver($event, index)" @drop="drop($event, index)" @dragend="endDrag">
            <i class="bi bi-grip-vertical plan-grip" aria-hidden="true"></i><span class="plan-no" :class="{ start: index === 0 }">{{ index ? index + 1 : '출발' }}</span>
            <span class="place-info"><strong>{{ item.title }}</strong><span class="place-addr">{{ index ? '이전 장소에서 ' + formatKm(haversine(state.items[index - 1], item)) : item.addr || '출발지' }}</span></span>
            <span class="plan-actions"><button type="button" :disabled="busy || !index" :aria-label="item.title + ' 앞으로'" @click="plan.move(index, index - 1)"><i class="bi bi-chevron-up"></i></button><button type="button" :disabled="busy || index === state.items.length - 1" :aria-label="item.title + ' 뒤로'" @click="plan.move(index, index + 2)"><i class="bi bi-chevron-down"></i></button><button type="button" :disabled="busy" :aria-label="item.title + ' 계획에서 빼기'" @click="plan.remove(item.no)"><i class="bi bi-x-lg"></i></button></span>
          </li>
        </ol>
      </div></div>
      <div class="col-lg-7"><PlanMap :items="state.items" /></div>
    </div>
  </div></section>
</template>
