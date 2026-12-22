<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useRegionGame } from '../../composables/useRegionGame'
import AppModal from '../AppModal.vue'
import DartMap from './DartMap.vue'
import RegionRoulette from './RegionRoulette.vue'

const props = defineProps({ initialMode: { type: String, required: true } })
const emit = defineEmits(['close'])
const router = useRouter()
const { mode, stage, phase, atlas, province, district, options, round, load, switchToRoulette, draw, reset } = useRegionGame(props.initialMode)
const isDart = computed(() => mode.value === 'dart')
const title = computed(() => isDart.value ? '지도 다트' : '룰렛')
const finished = computed(() => phase.value === 'result')
const busy = computed(() => phase.value === 'playing')
const sameName = computed(() => province.value?.name === district.value?.name)
const primary = ref(null)
const messages = {
  loading: '여행지를 불러오고 있어요',
  error: '여행지를 불러오지 못했어요',
  empty: '지금은 뽑을 수 있는 여행지가 없어요',
  mapError: '일부 지역의 지도를 표시할 수 없어요',
}

watch(phase, async () => {
  if (busy.value || phase.value === 'loading') return
  await nextTick()
  primary.value?.focus({ preventScroll: true })
})

function explore() {
  const query = finished.value ? { area: province.value.code, sigungu: district.value.code } : {}
  emit('close')
  router.push({ name: 'attractions', query })
}
</script>

<template>
  <AppModal open :label="title" size="modal-fullscreen" modal-class="region-game" @close="emit('close')">
    <div class="game-screen" :class="{ 'wheel-theme': !isDart }">
      <div class="sky" aria-hidden="true">
        <svg viewBox="0 0 450 210" class="flight-path">
          <path d="M-5 182C90 32 221 231 257 132C283 58 157 146 264 163Q313 171 377 81" stroke="#87b5d9" stroke-width="2.5" stroke-dasharray="8 9" fill="none"/>
          <path d="M342 62 424 18 392 104 379 72Z" fill="white"/>
          <path d="M379 72 424 18 366 65 363 88Z" fill="#aac8ef"/>
        </svg>
        <i v-for="n in 3" :key="n" class="cloud"></i>
      </div>
      <header>
        <div><i aria-hidden="true" class="bi" :class="isDart ? 'bi-bullseye' : 'bi-compass'"></i>{{ title }}</div>
        <button type="button" class="close-game" aria-label="게임 닫기" @click="emit('close')"><i aria-hidden="true" class="bi bi-x-lg"></i></button>
      </header>

      <div v-if="messages[phase]" class="game-message">
        <i v-if="phase === 'loading'" class="spinner-border"></i>
        <h2 role="status">{{ messages[phase] }}</h2>
        <button v-if="phase !== 'loading'" ref="primary" type="button" class="primary-action" @click="load">다시 시도</button>
        <button v-if="phase === 'empty'" type="button" class="secondary-action" @click="explore">지역별 관광지 보기</button>
        <button v-if="phase === 'mapError'" type="button" class="secondary-action" @click="switchToRoulette">룰렛으로 뽑기</button>
      </div>
      <div v-else class="game-layout">
        <div class="instructions" aria-live="polite" aria-atomic="true">
          <template v-if="finished">
            <span class="step"><i aria-hidden="true" class="bi bi-geo-alt-fill"></i> 오늘의 여행지</span>
            <h2><span v-if="!sameName" class="province">{{ province.name }}</span>{{ district.name }}</h2>
            <p>이 지역에서 가볼 만한 곳을 찾아보세요.</p>
          </template>
          <template v-else>
            <span class="step">
              <b><i v-if="province" class="bi bi-check-lg"></i><template v-else>1</template></b>시도
              <i aria-hidden="true" class="bi bi-chevron-right"></i>
              <span :class="{ pending: !province }"><b>2</b>시군구</span>
            </span>
            <h2 v-if="province"><span class="province">{{ province.name }}에서</span>어디로 갈까요?</h2>
            <h2 v-else>이번 여행은<br>어디로 <em>떠나볼까요?</em></h2>
            <p>{{ options.length }}개 {{ province ? '시군구' : '시도' }} 중 한 곳을 {{ isDart ? '다트로' : '룰렛으로' }} 뽑아보세요.</p>
          </template>
        </div>

        <div class="board">
          <DartMap v-if="isDart" :key="round" ref="stage" :options="options" :atlas="atlas" :province="province"/>
          <RegionRoulette v-else :key="'wheel' + round" ref="stage" :options="options"/>
        </div>

        <div class="actions">
          <template v-if="finished">
            <button ref="primary" type="button" class="primary-action" @click="explore">계획짜러 가기 <i aria-hidden="true" class="bi bi-arrow-right"></i></button>
            <div class="redraw">
              <button v-if="province.districts.length > 1" type="button" class="secondary-action" @click="reset(false)">시군구 다시 뽑기</button>
              <button type="button" class="secondary-action" @click="reset(true)">전국 다시 뽑기</button>
            </div>
          </template>
          <button v-else ref="primary" type="button" class="primary-action" :aria-disabled="busy" @click="draw">
            <i aria-hidden="true" class="bi" :class="isDart ? 'bi-crosshair' : 'bi-arrow-clockwise'"></i>
            {{ busy ? '뽑는 중…' : isDart ? '다트 던지기' : '룰렛 돌리기' }}
          </button>
        </div>
      </div>
    </div>
  </AppModal>
</template>

<style>
.region-game .modal-content { border-radius:0; }
</style>

<style scoped>
.game-screen {
  --accent:#4357ce; --ink:#192e54; --sky:#e3f4fd;
  position:relative; isolation:isolate; height:100%; overflow:auto; color:var(--ink);
  background:var(--sky); display:flex; flex-direction:column; word-break:keep-all;
}
.wheel-theme { --sky:#eeedff; --accent:#5747ca; }
.sky { position:absolute; z-index:-1; inset:0; overflow:hidden; pointer-events:none;
  background-image:linear-gradient(#ffffff5c 1px,transparent 1px),linear-gradient(90deg,#ffffff5c 1px,transparent 1px);
  background-size:48px 48px; }
.flight-path { position:absolute; width:33%; bottom:1%; left:-4%; opacity:.85; }
.cloud { position:absolute; width:110px; height:27px; background:white; border-radius:100px; opacity:.72; }
.cloud::before, .cloud::after { content:""; position:absolute; border-radius:50%; background:white; width:54px; height:54px; bottom:0; left:16px; }
.cloud::after { height:37px; width:37px; left:57px; }
.cloud:nth-of-type(1) { top:22%; left:30%; transform:scale(.8); }
.cloud:nth-of-type(2) { top:29%; right:-1%; transform:scale(1.6); }
.cloud:nth-of-type(3) { bottom:9%; right:10%; transform:scale(1.05); }
header, header div, .close-game, .step, .step span, .step b, .primary-action, .redraw { display:flex; align-items:center; }
header { justify-content:space-between; padding:clamp(14px,3.2vh,36px) 4vw 0; font-size:1.25rem; font-weight:850; }
header div { gap:.6rem; }
header div i { font-size:1.45rem; color:var(--accent); }
button { border:0; color:inherit; background:none; font-weight:700; }
button:focus-visible { outline:3px solid #182a51; outline-offset:5px; }
.close-game { justify-content:center; height:46px; width:46px; border-radius:50%; background:#ffffffdc; font-size:1.2rem; }
.close-game:hover { background:#fff; box-shadow:0 3px 10px #1f386121; }
.game-layout {
  flex:1; display:grid; width:min(90%,1300px); margin:0 auto;
  grid-template-columns:40% 60%; grid-template-rows:56% 44%; padding-bottom:clamp(28px,5vh,80px);
  grid-template-areas:"intro board" "controls board"; min-height:455px;
}
.instructions { grid-area:intro; align-self:end; padding:0 0 clamp(1.25rem, 4vh, 2.35rem) 8%; }
.step { gap:.5rem; font-weight:800; font-size:1.02rem; color:var(--accent); }
.step span { gap:.5rem; }
.step .pending { color:#667793; }
.step b { border-radius:50%; width:1.55rem; height:1.55rem; justify-content:center; background:var(--accent); color:white; font-size:.87rem; }
.pending b { background:#73819b; }
.step .bi-chevron-right { font-size:.75rem; margin:0 .2rem; color:#7185a2; }
h2 { font-size:clamp(1.8rem,3.72vw,3.65rem); font-weight:850; letter-spacing:-.065em; line-height:1.24; margin:1.3rem 0 .9rem; }
em { color:var(--accent); font-style:normal; }
.province { display:block; color:var(--accent); font-size:.77em; margin-bottom:.25em; }
p { color:#475b78; font-size:clamp(.94rem,1.36vw,1.18rem); font-weight:550; margin:0; letter-spacing:-.025em; }
.board { grid-area:board; height:min(78vh,740px,54vw); width:100%; min-height:370px; align-self:center; }
.actions { grid-area:controls; align-self:start; padding-left:8%; width:min(100%,365px); }
.primary-action { justify-content:center; gap:.7em; background:var(--button-primary); color:white; font-size:1.22rem; width:100%; padding:1rem .7rem; border-radius:1.15rem; box-shadow:0 5px 0 var(--button-primary-hover), 0 12px 24px rgba(var(--button-primary-rgb), .2); font-weight:800; }
.primary-action[aria-disabled=true] { cursor:wait; opacity:.7; }
.primary-action:not([aria-disabled=true]):hover { filter:brightness(1.1); }
.primary-action:not([aria-disabled=true]):active { transform:translateY(3px); box-shadow:0 2px 0 var(--button-primary-hover); }
.redraw { justify-content:space-evenly; margin-top:1.1rem; }
.secondary-action { color:#354866; padding:.65rem .3rem; font-size:.95rem; }
.secondary-action:hover { text-decoration:underline; text-underline-offset:4px; }
.game-message { flex:1; text-align:center; display:grid; justify-items:center; align-content:center; gap:1rem; padding:1.5rem; }
.game-message h2 { font-size:1.65rem; }
.game-message .primary-action { width:min(260px,100%); }
@media (max-width:800px) and (orientation:portrait), (max-width:550px) {
  header { font-size:1rem; padding:12px 5vw 0; }
  .close-game { width:40px; height:40px; font-size:1rem; }
  .game-layout { grid-template-columns:100%; grid-template-rows:auto 1fr auto; grid-template-areas:"intro" "board" "controls";
    justify-items:center; width:100%; padding:5px 0 max(22px,env(safe-area-inset-bottom)); min-height:545px; gap:10px; }
  .instructions, .actions { padding:0; text-align:center; }
  .step { justify-content:center; font-size:.88rem; }
  .step b { width:1.3rem; height:1.3rem; font-size:.8rem; }
  h2 { font-size:clamp(1.65rem, min(7.5vw, 4.3vh), 2.35rem); margin:.55rem 0 .4rem; }
  p { font-size:.9rem; }
  .board { min-height:250px; height:100%; max-height:103vw; }
  .actions { width:min(85%,365px); }
  .primary-action { font-size:1.08rem; padding:.82rem; }
  .redraw { margin-top:.5rem; }
  .secondary-action { font-size:.87rem; }
  .cloud:nth-of-type(1) { left:-16%; }
  .cloud:nth-of-type(2) { right:-21%; transform:scale(.9); }
  .flight-path { display:none; }
}
@media (orientation:landscape) and (max-height:560px) and (min-width:551px) {
  header { padding:6px 3vw 0; font-size:1rem; }
  .close-game { width:36px; height:36px; }
  .game-layout { min-height:270px; padding:0; width:96%; grid-template-columns:45% 55%; grid-template-rows:55% 45%; }
  .instructions { padding-bottom:1rem; }
  h2 { font-size:clamp(1.25rem,3.75vw,1.6rem); margin:.5rem 0 .4rem; }
  p { font-size:clamp(.72rem,1.95vw,.88rem); }
  .board { min-height:255px; height:82vh; }
  .primary-action { font-size:1rem; padding:.65rem; }
  .redraw { margin-top:.5rem; }
  .secondary-action { font-size:clamp(.72rem,2vw,.82rem); }
}
</style>
