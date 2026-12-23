<script setup>
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { request } from '../services/api'
import { useAuth } from '../stores/auth'
import PlanPicker from './plans/PlanPicker.vue'

const examples = ['부산 해운대구 맛집 알려줘', '경주 관광지 3곳 추천하고 내일 날씨도 알려줘', '내 여행 계획 첫날 날씨 괜찮아?']
const toolLabels = { searchAttractions: '관광지 검색', getAttractionDetail: '관광지 상세', searchNearby: '주변 검색', getWeather: '날씨 예보', getMyPlans: '내 계획 목록', getPlanDetail: '계획 상세' }
// 대화 번호: 같은 번호로 묻는 동안 서버가 앞 질문·답변을 기억한다. '새 대화'·로그인/로그아웃 때 새로 만든다.
const newConversation = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
const conversationId = ref(newConversation())
const router = getCurrentInstance()?.appContext.config.globalProperties.$router
const { user } = useAuth()
const pendingPlace = ref(null)
const open = ref(false)
const question = ref('')
const busy = ref(false)
const messages = ref([])
const input = ref(null)
const log = ref(null)
const fab = ref(null)
let controller

const parts = text => String(text || '').split(/(\*\*.+?\*\*)/g).map(value => ({ bold: value.startsWith('**') && value.endsWith('**'), text: value.startsWith('**') && value.endsWith('**') ? value.slice(2, -2) : value }))
const argumentsText = call => Object.entries(call.arguments || {}).filter(([, v]) => v !== null && v !== '').map(([k, v]) => k + '=' + String(v)).join(', ')
async function toggle(value) {
  open.value = value
  await nextTick()
  if (value) input.value?.focus()
  else fab.value?.focus()
}
async function scroll() { await nextTick(); if (log.value) log.value.scrollTop = log.value.scrollHeight }
async function ask(value = question.value) {
  const text = value.trim()
  if (!text || busy.value) return
  question.value = ''; busy.value = true
  messages.value.push({ who: 'me', text })
  const pending = { who: 'bot', text: '데이터를 찾아보는 중…', pending: true }
  messages.value.push(pending)
  const index = messages.value.length - 1
  scroll()
  controller = new AbortController()
  try {
    const result = await request('api/ai/chat', { method: 'POST', json: { message: text, conversationId: conversationId.value }, signal: controller.signal })
    messages.value[index] = { who: 'bot', text: result.answer, tools: result.toolCalls || [], places: result.places || [] }
  } catch (error) {
    if (error.name !== 'AbortError') messages.value[index] = { who: 'bot', text: error.message, error: true }
  } finally { busy.value = false; await scroll(); if (open.value) input.value?.focus() }
}
/** 새 대화: 화면의 대화를 지우고 번호를 새로 만든다. (서버는 새 번호의 앞 대화를 모른다) */
function restart() {
  controller?.abort()
  busy.value = false
  messages.value = []
  question.value = ''
  conversationId.value = newConversation()
  if (open.value) nextTick(() => input.value?.focus())
}
// 로그인·로그아웃하면 서버 세션이 바뀌어 앞 대화가 사라진다. 공용 PC 에서 앞 사람 대화가 보이지 않게 화면도 지운다.
watch(() => user.value?.id, (now, before) => { if (now !== before) restart() })
function showOnMap(place) {
  toggle(false)
  router?.push({ name: 'attractions', query: { q: place.title.slice(0, 30) } })
}
const escape = event => { if (event.key === 'Escape' && open.value && !pendingPlace.value) toggle(false) }
onMounted(() => document.addEventListener('keydown', escape))
onBeforeUnmount(() => { controller?.abort(); document.removeEventListener('keydown', escape) })
</script>

<template>
  <button ref="fab" type="button" class="ai-fab" :aria-expanded="open" aria-controls="aiPanel" @click="toggle(true)"><i class="bi bi-stars" aria-hidden="true"></i><span>AI 여행 도우미</span></button>
  <section id="aiPanel" class="ai-panel" :hidden="!open" aria-label="AI 여행 도우미">
    <header class="ai-head">
      <div><strong>AI 여행 도우미</strong><small>TripMate 관광지 DB · OpenWeatherMap 예보로 답해요</small></div>
      <div class="ai-head-actions">
        <button v-if="messages.length" type="button" class="ai-restart" title="앞 대화를 지우고 새로 시작해요" @click="restart"><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i>새 대화</button>
        <button type="button" class="btn-close" aria-label="닫기" @click="toggle(false)"></button>
      </div>
    </header>
    <div ref="log" class="ai-log" aria-live="polite">
      <div class="ai-msg bot"><p>안녕하세요! 관광지, 날씨, 내 여행 계획을 물어보세요.</p><div class="ai-examples"><button v-for="example in examples" :key="example" type="button" :disabled="busy" @click="ask(example)">{{ example }}</button></div></div>
      <div v-for="(message, index) in messages" :key="index" class="ai-msg" :class="[message.who, { pending: message.pending, error: message.error }]">
        <p style="white-space: pre-wrap"><span v-if="message.pending" class="spinner-border spinner-border-sm"></span><template v-for="(part, i) in parts(message.text)" :key="i"><strong v-if="part.bold">{{ part.text }}</strong><template v-else>{{ part.text }}</template></template></p>
        <ul v-if="message.places?.length" class="ai-places" aria-label="답변에 나온 장소">
          <li v-for="place in message.places" :key="place.no">
            <img v-if="place.image" :src="place.image" alt="" loading="lazy" @error="place.image = null">
            <span v-else class="ai-place-noimg" aria-hidden="true"><i class="bi bi-geo-alt"></i></span>
            <div class="ai-place-text"><strong>{{ place.title }}</strong><small>{{ [place.type, place.region].filter(Boolean).join(' · ') }}</small></div>
            <div class="ai-place-actions">
              <button type="button" class="ai-place-add" :aria-label="place.title + ' 여행계획에 담기'" @click="pendingPlace = place">+ 담기</button>
              <button type="button" class="ai-place-map" :aria-label="place.title + ' 지도에서 보기'" title="지도에서 보기" @click="showOnMap(place)"><i class="bi bi-map" aria-hidden="true"></i></button>
            </div>
          </li>
        </ul>
        <ol v-if="message.tools?.length" class="ai-tools"><li v-for="(call, i) in message.tools" :key="i" :class="{ fail: !call.success }" :title="call.error || argumentsText(call)"><i :class="call.success ? 'bi bi-check-circle' : 'bi bi-x-circle'"></i>{{ toolLabels[call.name] || call.name }}<code>{{ argumentsText(call) }}</code></li></ol>
        <div v-else-if="message.tools" class="ai-tools none">Tool 없이 답변</div>
      </div>
    </div>
    <form class="ai-form" @submit.prevent="ask()"><input ref="input" v-model="question" class="form-control" maxlength="500" placeholder="예: 제주 숙소 추천해줘" autocomplete="off" aria-label="질문" :disabled="busy"><button class="btn btn-primary" aria-label="보내기" :disabled="busy"><i class="bi bi-send-fill"></i></button></form>
  </section>
  <PlanPicker v-if="pendingPlace" :place="pendingPlace" @close="pendingPlace = null" />
</template>
