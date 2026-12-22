<script setup>
import { PLAN_LIMIT, planPeriod } from '../../services/plans'

defineProps({
  plans: { type: Array, required: true },
  picking: Boolean,
  selected: Number,
  busy: Boolean,
})
defineEmits(['select'])
</script>

<template>
  <ul class="plan-choices">
    <li v-for="plan in plans" :key="plan.planId">
      <button type="button" class="plan-choice" :aria-pressed="picking ? selected === plan.planId : undefined"
        :disabled="busy || (picking && plan.placeCount >= PLAN_LIMIT)" @click="$emit('select', plan.planId)">
        <span class="plan-choice-info">
          <strong>{{ plan.title }} <small v-if="plan.role === 'MEMBER'" class="badge text-bg-light">함께하는 여행</small></strong>
          <small><i class="bi bi-calendar3"></i>{{ planPeriod(plan) }}</small>
        </span>
        <span class="plan-count">{{ plan.placeCount }}{{ picking ? '/' + PLAN_LIMIT : '' }}곳{{ picking && plan.placeCount >= PLAN_LIMIT ? ' · 가득 참' : '' }}</span>
        <i v-if="!picking" class="bi bi-chevron-right" aria-hidden="true"></i>
        <i v-else-if="selected === plan.planId" class="bi bi-check-circle-fill" aria-hidden="true"></i>
      </button>
    </li>
  </ul>
</template>
