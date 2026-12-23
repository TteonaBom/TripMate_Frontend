<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L, { createMap } from '../../services/map'
import { hasCoordinates } from '../../data/attractions'
// origin: '내 위치에서 출발'을 켰을 때의 내 위치 { lat, lng }
const props = defineProps({ items: { type: Array, default: () => [] }, origin: { type: Object, default: null } })
const container = ref(null)
let map, layer, observer
const markers = new Map()
function draw() {
  if (!map) return
  layer.clearLayers(); markers.clear()
  const path = props.items.filter(hasCoordinates).map(item => [item.lat, item.lng])
  if (path.length > 1 && path.length === props.items.length) L.polyline(path, { className: 'plan-route', weight: 4, opacity: 0.85, dashArray: '8 8' }).addTo(layer)
  props.items.forEach((item, i) => {
    if (!hasCoordinates(item)) return
    const title = document.createElement('span'); title.textContent = item.title
    const marker = L.marker([item.lat, item.lng], { icon: L.divIcon({ className: 'plan-marker' + (i ? '' : ' start'), html: '<span>' + (i + 1) + '</span>', iconSize: [30, 30] }) }).bindTooltip(title).addTo(layer)
    markers.set(item.no, marker)
  })
  const bounds = [...path]
  if (props.origin) {
    const me = [props.origin.lat, props.origin.lng]
    if (path.length && path.length === props.items.length) L.polyline([me, path[0]], { color: '#8a93a8', weight: 3, opacity: 0.8, dashArray: '4 8' }).addTo(layer)
    L.marker(me, { icon: L.divIcon({ className: 'plan-marker me', html: '<span><i class="bi bi-person-fill"></i></span>', iconSize: [30, 30] }) }).bindTooltip('내 위치').addTo(layer)
    bounds.push(me)
  }
  if (bounds.length) map.fitBounds(L.latLngBounds(bounds).pad(0.2), { maxZoom: 14 })
}
// 상세 창의 '지도에서 보기': 지도로 내려가 그 장소를 가운데에 크게 보여 준다.
function focus(no) {
  const marker = markers.get(no)
  if (!marker) return
  container.value.scrollIntoView({ behavior: 'smooth', block: 'center' })
  map.setView(marker.getLatLng(), 15)
  marker.openTooltip()
}
defineExpose({ focus })
watch(() => [props.items, props.origin], draw, { deep: true })
onMounted(() => {
  map = createMap(container.value); layer = L.layerGroup().addTo(map)
  observer = new ResizeObserver(() => map.invalidateSize()); observer.observe(container.value)
  draw()
})
onBeforeUnmount(() => { observer?.disconnect(); map?.remove() })
</script>
<template><div class="map-card"><div id="planMap" ref="container" aria-label="여행 계획 경로 지도"></div></div></template>
