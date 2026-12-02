<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Chart from 'chart.js/auto'
import { TYPES } from '../../data/attractions'

const props = defineProps({ stats: Array, type: String, message: String })
const canvas = ref(null)
let chart
function draw() {
  if (!canvas.value) return
  chart?.destroy(); chart = null
  if (!props.stats) return
  const ids = Object.keys(TYPES)
  const counts = Object.fromEntries(props.stats.map(row => [row.contentTypeId, row.count]))
  chart = new Chart(canvas.value, {
    type: 'bar',
    data: { labels: ids.map(id => TYPES[id]), datasets: [{ label: '등록 건수', data: ids.map(id => counts[id] || 0), backgroundColor: ids.map(id => !props.type || id === props.type ? '#5b6ee8' : '#d5d9f3'), borderRadius: 6, maxBarThickness: 56 }] },
    options: {
      maintainAspectRatio: false, font: { family: getComputedStyle(document.body).fontFamily },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: context => ' ' + context.parsed.y.toLocaleString() + '건' } } },
      scales: { x: { grid: { display: false }, ticks: { color: '#666' } }, y: { beginAtZero: true, border: { display: false }, grid: { color: '#eef0f4' }, ticks: { color: '#999', precision: 0 } } },
    },
  })
}
watch(() => [props.stats, props.type], draw)
onMounted(draw)
onBeforeUnmount(() => chart?.destroy())
</script>
<template>
  <section class="section chart-section"><div class="container">
    <div class="section-head"><h2 class="section-title">유형별 관광 정보</h2><p>선택한 지역에 등록된 콘텐츠 수를 유형별로 비교해 보세요.</p></div>
    <div class="chart-card"><div class="chart-box"><canvas ref="canvas" aria-label="유형별 관광 정보 등록 건수 차트" role="img"></canvas><p v-if="!stats" class="chart-empty" role="status"><i class="bi bi-bar-chart"></i>{{ message || '시·도를 선택하면 통계가 표시됩니다.' }}</p></div></div>
  </div></section>
</template>
