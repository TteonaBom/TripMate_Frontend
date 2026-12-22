<script setup>
import { computed, ref, shallowRef } from 'vue'
import DartPin from './DartPin.vue'
import { dartPose, THROW_MS } from './dartMotion'
import { useGameMotion } from './useGameMotion'

const props = defineProps({
  options: { type: Array, required: true },
  atlas: { type: Object, required: true },
  province: Object,
})

// 한 번 던질 때마다 새로 마운트한다. 결과 화면에서는 그때의 지도와 좌표계를 유지한다.
const animate = useGameMotion()
const options = props.options
const province = props.province
const palette = ['#89ddbc', '#ffc28d', '#a9bbff', '#ffe088', '#8dd7eb', '#f6a7b4', '#c1acea']
const provinceColors = { 1:5, 2:4, 3:5, 4:3, 5:2, 6:5, 7:4, 8:6, 31:3, 32:0, 33:2, 34:1, 35:1, 36:0, 37:0, 38:3, 39:1 }
const shortNames = { 1:'서울', 2:'인천', 3:'대전', 4:'대구', 5:'광주', 6:'부산', 7:'울산', 8:'세종', 31:'경기', 32:'강원', 33:'충북', 34:'충남', 35:'경북', 36:'경남', 37:'전북', 38:'전남', 39:'제주' }
const regions = Object.values(province ? province.shape.districts : props.atlas)
const active = new Map(options.map(item => [item.shape, item]))
const shapes = regions.map((shape, i) => {
  const item = active.get(shape)
  return { shape, color: item ? palette[province ? i % palette.length : provinceColors[item.code]] : '#c2d7df' }
})

function viewport([x, y, w, h], final = false) {
  const scale = Math.min((final ? 465 : 550) / w, (final ? 416 : 458) / h)
  return { x: x + w / 2, y: y + h / 2, scale }
}

const start = viewport(province ? province.shape.box : [470, 380, 5850, 5520])
const end = shallowRef(start)
const resultName = ref('')
const winner = shallowRef(null)
const time = ref(0)
const aim = computed(() => winner.value ? project(winner.value.point, start) : [300, 250])
const pose = computed(() => dartPose(time.value * THROW_MS, aim.value))
const zoom = computed(() => pose.value.zoom)
const mix = (a, b, t) => a + (b - a) * t
const camera = computed(() => {
  const t = zoom.value
  // 큰 배율로 확대해도 다트 끝이 화면 안에 머물도록 화면 좌표를 보간한다.
  const scale = start.scale * (end.value.scale / start.scale) ** t
  return {
    scale,
    x: mix(start.x * start.scale, end.value.x * end.value.scale, t) / scale,
    y: mix(start.y * start.scale, end.value.y * end.value.scale, t) / scale,
  }
})
function project([x, y], view) {
  return [300 + (x - view.x) * view.scale, 250 + (y - view.y) * view.scale]
}
const target = computed(() => winner.value && project(winner.value.point, camera.value))
const dart = computed(() => {
  const { flight, x, y, angle, size } = pose.value
  // 착지 후 바늘 끝은 지도에 고정하고 몸통만 흔들린다.
  const [tipX, tipY] = flight === 1 ? target.value : [x, y]
  return 'translate(' + tipX + ' ' + tipY + ') rotate(' + angle + ') scale(' + size + ')'
})

// 밀집한 지역은 이름을 옆으로 옮기고 실제 위치까지 안내선을 긋는다.
const offsets = [[0, 0]]
for (let dx = -120; dx <= 120; dx += 12) {
  for (let dy = -108; dy <= 108; dy += 12) {
    // 글자 안에서 안내선이 끝나지 않도록 충분한 여백을 둔다.
    if (Math.abs(dx) >= 48 || Math.abs(dy) >= 24) offsets.push([dx, dy])
  }
}
offsets.sort(([ax, ay], [bx, by]) => (ax * ax + ay * ay) - (bx * bx + by * by))
const labels = []
for (const item of options) {
  const text = province ? item.name : shortNames[item.code]
  const [x, y] = project(item.shape.point, start)
  const width = text.length * 16 + 8
  for (const [dx, dy] of offsets) {
    const cx = x + dx, cy = y + dy
    if (cx < width / 2 || cx > 600 - width / 2 || cy < 13 || cy > 486) continue
    if (labels.some(l => Math.abs(l.cx - cx) < (width + l.width) / 2 && Math.abs(l.cy - cy) < 23)) continue
    labels.push({ x, y, cx, cy, width, text })
    break
  }
}

const guides = labels.filter(l => l.cx !== l.x || l.cy !== l.y)

function play(index) {
  const item = options[index]
  const single = item.districts?.length === 1
  if (single || province) resultName.value = single ? item.districts[0].name : item.name
  winner.value = single ? item.districts[0].shape : item.shape
  const destination = viewport(winner.value.box, !!resultName.value)
  if (resultName.value) destination.y -= 55 / destination.scale
  end.value = destination
  return animate(THROW_MS, t => { time.value = t })
}
defineExpose({ play })
</script>

<template>
  <div class="map-board" aria-hidden="true">
    <svg viewBox="0 0 600 600" :style="{ transform: 'translateY(' + pose.kick + 'px)' }">
      <g :transform="'translate(300 250) scale(' + camera.scale + ') translate(' + -camera.x + ' ' + -camera.y + ')'"
        fill-rule="evenodd" stroke-linejoin="round">
        <path v-for="({ shape, color }, i) in shapes" :key="i" :d="shape.path"
          :fill="color" :opacity="resultName ? 1 - zoom : 1" stroke="#fff" :stroke-width="1.7 / camera.scale" />
        <path v-if="pose.flight === 1" :d="winner.path" fill="#ffc46c" stroke="#e25a34" :stroke-width="3.5 / camera.scale"/>
      </g>
      <g v-if="pose.flight < 1" :opacity="(1 - pose.flight) ** 2">
        <g v-for="label in guides" :key="label.text">
          <line :x1="label.x" :y1="label.y" :x2="label.cx" :y2="label.cy" stroke="#415574" stroke-width="1.3"/>
          <circle :cx="label.x" :cy="label.y" r="2.4" fill="#415574"/>
        </g>
        <text v-for="label in labels" :key="label.text" :x="label.cx" :y="label.cy"
          text-anchor="middle" dominant-baseline="central">{{ label.text }}</text>
      </g>
      <g v-if="pose.flight === 1" :transform="'translate(' + target.join(' ') + ')'">
        <g v-if="pose.impact < 1" :opacity="1 - pose.impact ** 2">
          <circle :r="16 + 64 * pose.impact" fill="none" stroke="white" :stroke-width="6 * (1 - pose.impact)"/>
          <g v-for="i in 10" :key="i" :transform="'rotate(' + i * 36 + ')'">
            <path d="M-4 0 0 -31 4 0Z" :fill="i % 2 ? '#ffab14' : '#fff'"
              :transform="'translate(0 ' + (-19 - 57 * pose.impact) + ') scale(1 ' + (1 - pose.impact) + ')'"/>
          </g>
        </g>
        <circle r="13" fill="white" stroke="#f64d46" stroke-width="5"/>
        <circle r="5" fill="#db332f"/>
      </g>
      <ellipse v-if="pose.pull < 1" cx="300" cy="589" rx="40" ry="7" fill="#638bac" :opacity=".22 * (1 - pose.pull)"/>
      <g v-if="resultName && time === 1" :transform="'translate(' + target[0] + ' ' + (target[1] - 50) + ')'">
        <rect x="-65" y="-24" width="130" height="43" rx="14" fill="#213967"/>
        <path d="M-10 18 0 28 10 18Z" fill="#213967"/>
        <text class="result-label" text-anchor="middle" dominant-baseline="central" y="-3">{{ resultName }}</text>
      </g>
      <g class="dart" :transform="dart">
        <g v-if="pose.flight > 0 && pose.flight < 1" fill="#fff" :opacity=".85 * pose.flight">
          <path d="M-14 31 -10 31 -12 115Z M10 31 14 31 12 115Z M-3 85 3 85 0 158Z"/>
        </g>
        <DartPin :lean="pose.lean" :roll="pose.roll"/>
      </g>
    </svg>
    <small>출처 국가공간정보포털, 공공데이터포털 / KnellBalm 가공</small>
  </div>
</template>

<style scoped>
.map-board { width:100%; height:100%; display:flex; flex-direction:column; align-items:center; }
svg { width:100%; height:100%; min-height:0; flex:1; overflow:hidden; filter:drop-shadow(0 5px 0 #81b5ce85); }
text { fill:#20365e; font-weight:850; font-size:16px; stroke:#ffffffdb; stroke-width:3.5; paint-order:stroke; stroke-linejoin:round; }
.result-label { fill:white; font-size:20px; stroke:none; }
.dart { filter:drop-shadow(4px 5px 3px #254c6b42); }
small { font-size:.68rem; color:#506882; margin-top:7px; }
</style>
