<script setup>
import SharedMemo from './SharedMemo.vue'

const props = defineProps({ fields: { type: Object, required: true }, live: Object })
function locked(field) {
  const live = props.live
  if (!live) return ''
  if (field !== 'BUDGET' && props.fields.role !== 'OWNER') return '방장만 수정 가능'
  if (!live.ready) return '연결 대기 중'
  const holder = live.locks[field]
  return holder && !live.mine[field] ? holder.name + '님이 수정 중' : ''
}
function binding(field) {
  const live = props.live
  if (!live) return {}
  return {
    disabled: !live.ready || (field !== 'BUDGET' && props.fields.role !== 'OWNER') ||
      (!!locked(field) && live.locks[field]?.membershipId !== props.fields.membershipId),
    onFocus: () => live.begin(field),
    onInput: () => live.save(field),
    onBlur: () => live.end(field),
  }
}
</script>

<template>
  <div class="plan-form-top">
    <div class="plan-title">
      <label class="filter-label" for="planTitle"><i class="bi bi-pencil"></i>여행 이름 (필수) <small>{{ locked('TITLE') }}</small></label>
      <input id="planTitle" v-bind="binding('TITLE')" v-model="fields.title" class="form-control" maxlength="50" required placeholder="예) 부산 2박 3일">
    </div>
    <div class="plan-dates">
      <label class="filter-label" for="planStart"><i class="bi bi-calendar-event"></i>여행 기간 (필수) <small>{{ locked('DATES') }}</small></label>
      <div class="plan-date-row">
        <input id="planStart" v-bind="binding('DATES')" v-model="fields.startDate" type="date" class="form-control" aria-label="여행 시작일" required>
        <span>~</span>
        <input id="planEnd" v-bind="binding('DATES')" v-model="fields.endDate" type="date" class="form-control" :min="fields.startDate" aria-label="여행 종료일" required>
      </div>
    </div>
    <div class="plan-budget">
      <label class="filter-label" for="planBudget"><i class="bi bi-wallet2"></i>예상 경비 (원) <small>{{ locked('BUDGET') }}</small></label>
      <input id="planBudget" v-bind="binding('BUDGET')" v-model="fields.budget" type="number" class="form-control" min="0" max="1000000000" placeholder="300000">
    </div>
  </div>
  <SharedMemo v-if="live" :live="live" />
  <template v-else>
  <label class="filter-label" for="planMemo"><i class="bi bi-card-text"></i>상세 계획 · 메모</label>
  <textarea id="planMemo" v-model="fields.memo" class="form-control" rows="2" maxlength="1000" placeholder="교통편, 숙소 예약, 준비물 등을 적어 두세요."></textarea>
  </template>
</template>
