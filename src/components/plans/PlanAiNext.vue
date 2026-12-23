<script setup>
// 기획서 4-4 "AI 추천 다음 장소": 방문 순서에서 고른 장소 근처의 관광지·음식점 3곳을 AI 가 골라 준다.
// '내 성향 반영'은 다녀온 여행(종료일이 지난 계획)에 담은 장소를 바탕으로 추천한다. 다녀온 여행이 없으면 추천 대신 그 이유를 안내한다.
import { computed, reactive, ref, watch } from 'vue'
import { getTaste, recommendNext } from '../../services/aiRecommend'
import { PLAN_LIMIT } from '../../services/plans'
import { formatKm, hasCoordinates } from '../../data/attractions'

const props = defineProps({
  base: { type: Object, default: null },
  items: { type: Array, required: true },
  user: { type: Object, default: null },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['add', 'login'])

const tab = ref('next')
const taste = ref(null)
const tasteError = ref('')
const loading = ref(false)
const error = ref('')
// 기준 장소·탭마다 받은 결과를 기억한다. 탭을 오가도 다시 묻지 않고, '다시 추천받기'에서 이미 본 곳을 뺀다.
const results = reactive({})
let token = 0

const tasteKnown = computed(() => taste.value?.placeCount > 0)
const visitedText = computed(() => {
  const names = (taste.value?.places || []).map(place => place.title)
  return names.length > 3 ? names.slice(0, 3).join(', ') + ' 외 ' + (names.length - 3) + '곳' : names.join(', ')
})
const key = computed(() => props.base ? props.base.no + ':' + tab.value : '')
const result = computed(() => results[key.value])
const located = computed(() => props.base && hasCoordinates(props.base))
const planned = computed(() => new Set(props.items.map(item => item.no)))
const full = computed(() => props.items.length >= PLAN_LIMIT)

async function loadTaste() {
  const userId = props.user?.id
  taste.value = null
  tasteError.value = ''
  if (!userId) return
  try {
    const data = await getTaste()
    if (userId === props.user?.id) taste.value = data
  } catch (e) {
    if (userId === props.user?.id) tasteError.value = e.message
  }
}
async function load(again = false) {
  if (!props.user || !located.value || (tab.value === 'taste' && !tasteKnown.value)) return
  const current = key.value
  const previous = results[current]
  const seen = again && previous ? [...previous.seen, ...previous.places.map(p => p.no)] : []
  const mine = ++token
  loading.value = true
  error.value = ''
  try {
    const data = await recommendNext(props.base.no, {
      taste: tab.value === 'taste', excludeNos: [...new Set([...planned.value, ...seen])],
    })
    if (mine !== token) return
    // 다시 받아도 더 없으면 처음부터 다시 보여 준다.
    if (again && !data.places.length && seen.length) { results[current] = { ...previous, seen: [] }; return load(false) }
    results[current] = { ...data, seen }
  } catch (e) {
    if (mine === token) error.value = e.status === 401 ? '로그인이 만료되었어요. 다시 로그인해 주세요.' : e.message
  } finally {
    if (mine === token) loading.value = false
  }
}
watch(key, () => { if (!result.value) load() }, { immediate: true })
// 성향 탭을 먼저 연 뒤 성향이 도착하면 그때 추천을 받는다.
watch(tasteKnown, known => { if (known && tab.value === 'taste' && !result.value) load() })
// 다른 계정으로 로그인하면 성향과 결과를 새로 받는다.
watch(() => props.user?.id, () => {
  for (const k of Object.keys(results)) delete results[k]
  tab.value = 'next'
  loadTaste()
  load()
})
loadTaste()
</script>
<template>
  <section class="plan-ai" aria-labelledby="planAiTitle">
    <div class="plan-ai-head">
      <h2 id="planAiTitle"><i class="bi bi-stars" aria-hidden="true"></i>AI 추천 다음 장소</h2>
      <button v-if="user && located && result?.places.length" type="button" class="plan-ai-again" :disabled="loading" @click="load(true)">
        <i class="bi bi-arrow-clockwise" aria-hidden="true"></i>다시 추천받기
      </button>
    </div>
    <div v-if="!user" class="plan-ai-guest">
      <p>로그인하면 AI 추천을 받을 수 있어요.</p>
      <button type="button" class="btn btn-light" @click="emit('login')">로그인</button>
    </div>
    <template v-else-if="base">
      <div class="plan-ai-tabs" role="tablist">
        <button type="button" role="tab" :aria-selected="tab === 'next'" :class="{ active: tab === 'next' }" @click="tab = 'next'">{{ base.title }} 다음으로</button>
        <button type="button" role="tab" :aria-selected="tab === 'taste'" :class="{ active: tab === 'taste' }" @click="tab = 'taste'">내 성향 반영</button>
      </div>
      <div v-if="tab === 'taste' && tasteKnown" class="plan-ai-taste">
        <p>다녀온 여행 {{ taste.planCount }}개 기준:
          <span v-for="type in taste.types.slice(0, 4)" :key="type.contentTypeId">{{ type.name }} {{ type.percent }}%</span></p>
        <p>다녀온 곳: {{ visitedText }} · 다녀온 곳은 빼고 추천해요.</p>
      </div>
      <p v-else-if="tab === 'next'" class="plan-ai-hint">방문 순서에서 장소 이름을 누르면 그 장소를 기준으로 추천해요.</p>
      <p v-if="!located" class="plan-ai-msg">위치 정보가 없는 장소는 추천할 수 없어요. 방문 순서에서 다른 장소를 골라 주세요.</p>
      <p v-else-if="tab === 'taste' && tasteError" class="plan-ai-msg error" role="alert">여행 성향을 불러오지 못했어요. {{ tasteError }} <button type="button" class="btn btn-link btn-sm" @click="loadTaste">다시 시도</button></p>
      <p v-else-if="tab === 'taste' && !taste" class="plan-ai-msg" role="status">여행 성향을 불러오는 중이에요.</p>
      <p v-else-if="tab === 'taste' && !tasteKnown" class="plan-ai-msg">아직 다녀온 여행이 없어요. 장소를 담은 여행계획의 종료일이 지나면 그 여행을 바탕으로 추천해 드려요.</p>
      <p v-else-if="loading" class="plan-ai-msg" role="status"><span class="spinner-border spinner-border-sm" aria-hidden="true"></span> AI가 {{ base.title }} 근처에서 고르고 있어요.</p>
      <p v-else-if="error" class="plan-ai-msg error" role="alert">{{ error }} <button type="button" class="btn btn-link btn-sm" @click="load()">다시 시도</button></p>
      <p v-else-if="result && !result.places.length" class="plan-ai-msg">근처 20km 안에 추천할 관광지·음식점이 없어요.</p>
      <template v-else-if="result">
        <p v-if="!result.ai" class="plan-ai-msg">AI 응답을 받지 못해 가까운 곳부터 보여 드려요.</p>
        <ul class="plan-ai-cards">
          <li v-for="place in result.places" :key="place.no" class="plan-ai-card">
            <strong>{{ place.title }}</strong>
            <small>{{ place.contentTypeName || '장소' }} · {{ formatKm(place.distanceKm) }}</small>
            <p v-if="place.reason">{{ place.reason }}</p>
            <button v-if="planned.has(place.no)" type="button" class="plan-ai-add done" disabled><i class="bi bi-check-lg" aria-hidden="true"></i>담음</button>
            <button v-else type="button" class="plan-ai-add" :disabled="disabled || full" :title="full ? '장소는 ' + PLAN_LIMIT + '곳까지 담을 수 있어요.' : undefined"
              :aria-label="place.title + ' 계획에 담기'" @click="emit('add', place)">+ 담기</button>
          </li>
        </ul>
      </template>
    </template>
  </section>
</template>
