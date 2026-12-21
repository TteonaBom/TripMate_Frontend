<script setup>
defineProps({ fields: { type: Object, required: true } })
</script>

<template>
  <div class="plan-form-top">
    <div class="plan-title">
      <label class="filter-label" for="planTitle"><i class="bi bi-pencil"></i>여행 이름 (필수)</label>
      <input id="planTitle" v-model="fields.title" class="form-control" maxlength="50" required placeholder="예) 부산 2박 3일">
    </div>
    <div class="plan-dates">
      <label class="filter-label" for="planStart"><i class="bi bi-calendar-event"></i>여행 기간 (필수)</label>
      <div class="plan-date-row">
        <input id="planStart" v-model="fields.startDate" type="date" class="form-control" aria-label="여행 시작일" required>
        <span>~</span>
        <input id="planEnd" v-model="fields.endDate" type="date" class="form-control" :min="fields.startDate" aria-label="여행 종료일" required>
      </div>
    </div>
    <div class="plan-budget">
      <label class="filter-label" for="planBudget"><i class="bi bi-wallet2"></i>예상 경비 (원)</label>
      <input id="planBudget" v-model="fields.budget" type="number" class="form-control" min="0" max="1000000000" placeholder="300000">
    </div>
  </div>
  <label class="filter-label" for="planMemo"><i class="bi bi-card-text"></i>상세 계획 · 메모</label>
  <textarea id="planMemo" v-model="fields.memo" class="form-control" rows="2" maxlength="1000" placeholder="교통편, 숙소 예약, 준비물 등을 적어 두세요."></textarea>
</template>
