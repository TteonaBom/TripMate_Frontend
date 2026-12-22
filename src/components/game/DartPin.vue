<script setup>
import { computed } from 'vue'

const props = defineProps({
  lean: { type: Number, default: 1 },
  roll: { type: Number, default: 35 },
})

// 축을 따라 90도 간격으로 붙은 네 날개를 투영하고 먼 쪽부터 그린다.
const fins = computed(() => {
  const depth = Math.sqrt(1 - props.lean ** 2)
  return Array.from({ length: 4 }, (_, i) => {
    const angle = (props.roll + 90 * i) * Math.PI / 180
    const z = Math.sin(angle)
    return { i, z, transform: 'matrix(' + Math.cos(angle) + ' ' + (z * depth) + ' 0 ' + props.lean + ' 0 0)' }
  }).sort((a, b) => a.z - b.z)
})
</script>

<template>
  <g>
    <g :transform="'scale(1 ' + lean + ')'">
      <path d="M0 0 3 30H-3Z" fill="#233456"/>
      <path d="M-2 21H2V67H-2Z" fill="#355079"/>
      <path d="M-4 23 -7 30V53L-4 59H4L7 53V30L4 23Z" fill="#192b51"/>
      <path d="M-3 24 -5 31V52L-3 57H0V24Z" fill="#758ab0"/>
      <path d="M-6 31H6M-6 39H6M-6 47H6" stroke="#ffcd56" stroke-width="4"/>
    </g>
    <g v-for="fin in fins" :key="fin.i" :transform="fin.transform">
      <path d="M0 59 23 79 25 102 0 94Z" :fill="fin.z < 0 ? '#bf303e' : fin.z < .75 ? '#ff7947' : '#f34242'"/>
      <path d="M0 61 5 72 6 96 0 94Z" fill="#a12039" opacity=".42"/>
      <path d="M6 77 24 87 24 93 6 84Z" fill="#ffdb70"/>
      <path d="M0 59 23 79 25 102" fill="none" stroke="#ffac6e" stroke-width="1.6"/>
    </g>
    <ellipse :cy="94 * lean" rx="3" ry="2.5" fill="#7e2536"/>
  </g>
</template>
