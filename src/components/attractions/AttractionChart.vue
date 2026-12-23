<script setup>
import { ref, watch } from 'vue'
import { TYPES } from '../../data/attractions'

const props = defineProps({ stats: Array, type: String, message: String })
const canvas = ref(null)
const chartError = ref('')
watch([canvas, () => props.stats, () => props.type], async ([element, stats, type], _, onCleanup) => {
  chartError.value = ''
  if (!element || !stats) return
  let active = true
  let chart
  onCleanup(() => { active = false; chart?.destroy() })

  // 통계가 필요할 때만 로드해 차트 모듈 오류가 관광지 검색 화면 진입을 막지 않게 한다.
  const Chart = await import('chart.js/auto').then(module => module.default).catch(() => null)
  if (!active) return
  if (!Chart) {
    chartError.value = '차트를 불러올 수 없습니다.'
    return
  }
  const ids = Object.keys(TYPES)
  const counts = Object.fromEntries(stats.map(row => [row.contentTypeId, row.count]))
  chart = new Chart(element, {
    type: 'bar',
    data: { labels: ids.map(id => TYPES[id]), datasets: [{ label: '등록 건수', data: ids.map(id => counts[id] || 0), backgroundColor: ids.map(id => !type || id === type ? '#5b6ee8' : '#d5d9f3'), borderRadius: 6, maxBarThickness: 56 }] },
    options: {
      maintainAspectRatio: false, font: { family: getComputedStyle(document.body).fontFamily },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: context => ' ' + context.parsed.y.toLocaleString() + '건' } } },
      scales: { x: { grid: { display: false }, ticks: { color: '#666' } }, y: { beginAtZero: true, border: { display: false }, grid: { color: '#eef0f4' }, ticks: { color: '#999', precision: 0 } } },
    },
  })
})
</script>
<template>
  <section class="section chart-section"><div class="container">
    <div class="section-head"><h2 class="section-title">유형별 관광 정보</h2><p>선택한 지역에 등록된 콘텐츠 수를 유형별로 비교해 보세요.</p></div>
    <div class="chart-card"><div class="chart-box"><canvas ref="canvas" aria-label="유형별 관광 정보 등록 건수 차트" role="img"></canvas><p v-if="!stats || chartError" class="chart-empty" role="status"><i class="bi bi-bar-chart"></i>{{ chartError || message || '시·도를 선택하면 통계가 표시됩니다.' }}</p></div></div>
  </div></section>
</template>
