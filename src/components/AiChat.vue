<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { request } from '../services/api'

const examples = ['부산 해운대구 맛집 알려줘', '경주 관광지 3곳 추천하고 내일 날씨도 알려줘', '내 여행 계획 첫날 날씨 괜찮아?']
const toolLabels = { searchAttractions: '관광지 검색', getAttractionDetail: '관광지 상세', getWeather: '날씨 예보', getMyPlans: '내 계획 목록', getPlanDetail: '계획 상세' }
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
    const result = await request('api/ai/chat', { method: 'POST', json: { message: text }, signal: controller.signal })
    messages.value[index] = { who: 'bot', text: result.answer, tools: result.toolCalls || [] }
  } catch (error) {
    if (error.name !== 'AbortError') messages.value[index] = { who: 'bot', text: error.message, error: true }
  } finally { busy.value = false; await scroll(); if (open.value) input.value?.focus() }
}
const escape = event => { if (event.key === 'Escape' && open.value) toggle(false) }
onMounted(() => document.addEventListener('keydown', escape))
onBeforeUnmount(() => { controller?.abort(); document.removeEventListener('keydown', escape) })
</script>

<template>
  <button ref="fab" type="button" class="ai-fab" :aria-expanded="open" aria-controls="aiPanel" @click="toggle(true)"><i class="bi bi-stars" aria-hidden="true"></i><span>AI 여행 도우미</span></button>
  <section id="aiPanel" class="ai-panel" :hidden="!open" aria-label="AI 여행 도우미">
    <header class="ai-head"><div><strong>AI 여행 도우미</strong><small>TripMate 관광지 DB · OpenWeatherMap 예보로 답해요</small></div><button type="button" class="btn-close" aria-label="닫기" @click="toggle(false)"></button></header>
    <div ref="log" class="ai-log" aria-live="polite">
      <div class="ai-msg bot"><p>안녕하세요! 관광지, 날씨, 내 여행 계획을 물어보세요.</p><div class="ai-examples"><button v-for="example in examples" :key="example" type="button" :disabled="busy" @click="ask(example)">{{ example }}</button></div></div>
      <div v-for="(message, index) in messages" :key="index" class="ai-msg" :class="[message.who, { pending: message.pending, error: message.error }]">
        <p style="white-space: pre-wrap"><span v-if="message.pending" class="spinner-border spinner-border-sm"></span><template v-for="(part, i) in parts(message.text)" :key="i"><strong v-if="part.bold">{{ part.text }}</strong><template v-else>{{ part.text }}</template></template></p>
        <ol v-if="message.tools?.length" class="ai-tools"><li v-for="(call, i) in message.tools" :key="i" :class="{ fail: !call.success }" :title="call.error || argumentsText(call)"><i :class="call.success ? 'bi bi-check-circle' : 'bi bi-x-circle'"></i>{{ toolLabels[call.name] || call.name }}<code>{{ argumentsText(call) }}</code></li></ol>
        <div v-else-if="message.tools" class="ai-tools none">Tool 없이 답변</div>
      </div>
    </div>
    <form class="ai-form" @submit.prevent="ask()"><input ref="input" v-model="question" class="form-control" maxlength="500" placeholder="예: 제주 숙소 추천해줘" autocomplete="off" aria-label="질문" :disabled="busy"><button class="btn btn-primary" aria-label="보내기" :disabled="busy"><i class="bi bi-send-fill"></i></button></form>
  </section>
</template>
