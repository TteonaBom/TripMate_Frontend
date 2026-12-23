<script setup>
import { onDeactivated, ref } from 'vue'
import DartPin from './DartPin.vue'
import GameModal from './GameModal.vue'

const mode = ref('')
onDeactivated(() => { mode.value = '' })
</script>

<template>
  <div class="game-options" role="group" aria-label="여행지 뽑기">
    <button type="button" aria-haspopup="dialog" @click="mode = 'dart'">
      <span class="option-copy">
        <strong>지도 다트</strong>
        <span>지도 위에 다트를 던져<br>다음 여행지를 찾아보세요.</span>
        <span class="play">시작하기 <i class="bi bi-arrow-right"></i></span>
      </span>
      <svg viewBox="0 0 280 240" aria-hidden="true">
        <g transform="rotate(-10 140 120)">
          <path d="M23 87 96 59 170 87 244 56V189L170 218 96 191 23 216Z" fill="#b6d3e6"/>
          <path d="M23 81 96 53 170 81 244 50V183L170 212 96 185 23 210Z" fill="#a1e2d0" stroke="white" stroke-width="8" stroke-linejoin="round"/>
          <path d="M96 57 170 85V207L96 181Z" fill="#76c7bd"/>
          <path d="M27 143 76 148 96 132 131 161 170 146 218 166 240 143V180L170 207 96 181 27 204Z" fill="#84bcfa"/>
          <path d="M46 124Q51 90 86 101T137 128T187 113" fill="none" stroke="#235585" stroke-width="3" stroke-dasharray="6 5"/>
          <circle cx="46" cy="124" r="6" fill="#355894" stroke="white" stroke-width="3"/>
          <ellipse cx="187" cy="113" rx="32" ry="21" fill="#fff" stroke="#fa564f" stroke-width="8"/>
          <ellipse cx="187" cy="113" rx="13" ry="8" fill="#fa564f"/>
          <DartPin transform="translate(187 113) rotate(-142) scale(1.02)"/>
        </g>
      </svg>
    </button>
    <button type="button" aria-haspopup="dialog" @click="mode = 'roulette'">
      <span class="option-copy">
        <strong>룰렛</strong>
        <span>룰렛을 돌려 시도부터<br>시군구까지 뽑아보세요.</span>
        <span class="play">시작하기 <i class="bi bi-arrow-right"></i></span>
      </span>
      <svg viewBox="0 0 280 240" aria-hidden="true">
        <g transform="translate(145 128) rotate(12)">
          <circle cy="7" r="103" fill="#a88dca"/>
          <circle r="104" fill="#293f7c"/>
          <path v-for="(color, i) in ['#ff8477','#ffe099','#81d9cb','#91abff','#ff8477','#ffe099','#81d9cb','#91abff']"
            :key="i" d="M0 0V-89A89 89 0 0 1 62.93 -62.93Z" :transform="'rotate(' + (i * 45 - 22.5) + ')'" :fill="color"/>
          <circle v-for="i in 24" :key="i" cy="-96" r="2.5" :transform="'rotate(' + i * 15 + ')'" fill="#fff3c8"/>
          <circle r="26" fill="#fff" stroke="#293f7c" stroke-width="6"/>
          <path d="M0 -17 5 -5 17 0 5 5 0 17 -5 5 -17 0 -5 -5Z" fill="#ffaf21"/>
          <path d="M-16 -106Q0 -126 16 -106L0 -66Z" stroke="#fff" stroke-width="4" stroke-linejoin="round" fill="#fa5148"/>
          <circle cy="-101" r="5" fill="#fff"/>
        </g>
      </svg>
    </button>
  </div>
  <GameModal v-if="mode" :initial-mode="mode" @close="mode = ''" />
</template>

<style scoped>
.game-options { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:1.25rem; }
.game-options button { display:flex; align-items:center; justify-content:space-between; padding:clamp(1.5rem,3vw,3rem); padding-right:2%; border:0; border-radius:1.25rem; background:#e1f4fe; color:#192e54; text-align:left; overflow:hidden; }
.game-options button + button { background:#f1ecff; }
.option-copy { display:grid; gap:.7rem; font-size:clamp(.9rem,1.16vw,1.1rem); font-weight:500; letter-spacing:-.035em; }
.option-copy strong { font-size:clamp(1.55rem,2.25vw,2.25rem); font-weight:850; }
.game-options svg { width:51%; }
.play { display:flex; align-items:center; gap:.6rem; margin-top:1.15rem; font-size:.95rem; font-weight:750; }
@media (prefers-reduced-motion:no-preference) {
  .game-options svg { transition:transform .3s; }
  .game-options button:is(:hover,:focus-visible) svg { transform:rotate(5deg) scale(1.06); }
}
@media(max-width:991px) {
  .game-options { grid-template-columns:1fr; gap:1rem; }
  .game-options svg { width:48%; max-width:205px; }
  .play { margin-top:.4rem; }
}
@media(max-width:390px) {
  .game-options button { padding-left:1rem; }
  .game-options svg { width:43%; }
  .option-copy { font-size:.82rem; }
}
</style>
