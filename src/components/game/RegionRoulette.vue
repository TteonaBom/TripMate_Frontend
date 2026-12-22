<script setup>
import { computed, ref } from 'vue'
import { useGameMotion } from './useGameMotion'

const props = defineProps({ options: { type: Array, required: true } })
const animate = useGameMotion()
const colors = ['#80dbcb', '#ffdc82', '#ff9c89', '#b4affb', '#91cef9', '#f9b9d8']
const degrees = 360 / props.options.length
const angle = ref(0)
const spin = ref(false)
const stopped = ref(false)
const index = computed(() => Math.round((360 - angle.value % 360) / degrees) % props.options.length)
function sectorColor(i) {
  if (stopped.value && i === index.value) return '#fff1ac'
  // 끝과 시작이 맞닿는 칸의 색도 다르게 한다.
  if (i === props.options.length - 1 && i % colors.length === 0) return colors[2]
  return colors[i % colors.length]
}
const radians = degrees / 2 * Math.PI / 180
const x = 241 * Math.sin(radians)
const y = -241 * Math.cos(radians)
const slice = 'M0 0 L' + -x + ' ' + y + ' A241 241 0 0 1 ' + x + ' ' + y + 'Z'
const labelSize = Math.min(23, 555 / props.options.length)
const abbreviated = name => name.replace('특별자치도', '').replace('특별자치시', '').replace('특별시', '').replace('광역시', '')

async function play(winner) {
  spin.value = true
  const target = 360 * 6 - winner * degrees
  await animate(3350, t => { angle.value = target * (1 - (1 - t) ** 3.6) })
  stopped.value = true
  spin.value = false
}
defineExpose({ play })
</script>

<template>
  <div class="wheel" aria-hidden="true">
    <div class="tick" :class="{ selected: stopped }">{{ options[index].name }}</div>
    <svg viewBox="-286 -292 572 580">
      <circle cy="8" r="270" fill="#162c58"/>
      <circle r="270" fill="#324e88" stroke="#203766" stroke-width="4"/>
      <circle r="246" fill="#203766" stroke="#91baf7" stroke-width="2"/>
      <g :transform="'rotate(' + angle + ')'">
        <circle v-for="i in 48" :key="i" :transform="'rotate(' + i * 7.5 + ')'" cy="-258" :r="i % 2 ? 3 : 5" :fill="i % 2 ? '#c0dbff' : '#ffe7a1'"/>
        <g v-for="(item, i) in options" :key="item.code" :transform="'rotate(' + i * degrees + ')'">
          <component :is="options.length === 1 ? 'circle' : 'path'" :d="slice" r="241"
            :fill="sectorColor(i)"
            :stroke="stopped && i === index ? '#ff6258' : '#ffffff'" :stroke-width="stopped && i === index ? 5 : 1.6" />
          <text :font-size="labelSize" text-anchor="middle" dominant-baseline="central"
            :transform="'translate(0 -161) rotate(' + (i * degrees >= 180 ? 90 : -90) + ')'">
            {{ abbreviated(item.name) }}
          </text>
        </g>
      </g>
      <circle cy="6" r="63" fill="#233862" opacity=".25"/>
      <circle r="62" fill="#fff8e9" stroke="#223963" stroke-width="7"/>
      <circle r="48" fill="none" stroke="#e6b659" stroke-width="2"/>
      <g :transform="'rotate(' + (spin ? -angle * .18 : -26) + ')'">
        <path d="M0 -41 10 -10 41 0 10 10 0 41 -10 10 -41 0 -10 -10Z" fill="#ffbd3e"/>
        <path d="M0 -41 10 -10 0 0 -10 -10Z" fill="#f44c4e"/>
        <path d="M0 41 10 10 0 0 -10 10Z" fill="#2a467b"/>
        <circle r="6" fill="#fff"/>
      </g>
      <path d="M-21 -253A23 23 0 1 1 21 -253L0 -209Z" fill="#ff534a" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>
      <circle cy="-262" r="8" fill="#fff9df"/>
    </svg>
  </div>
</template>

<style scoped>
.wheel { display:flex; flex-direction:column; align-items:center; justify-content:center; width:100%; height:100%; gap:5px; }
.tick { background:white; font-size:clamp(.93rem,2.1vh,1.2rem); font-weight:800; padding:.38em 1.15em; color:#253b69; border-radius:2em; box-shadow:0 3px 0 #aecde2; }
.selected { color:#bd3730; }
svg { flex:0 1 auto; min-height:0; width:100%; height:calc(100% - 50px); filter:drop-shadow(0 14px 10px #35579426); }
text { font-weight:800; letter-spacing:-.03em; fill:#192e54; }
</style>
