<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L, { createMap } from '../../services/map'
import { hasCoordinates } from '../../data/attractions'
const props = defineProps({ items: { type: Array, default: () => [] } })
const container = ref(null)
let map, layer, observer
function draw() {
  if (!map) return
  layer.clearLayers()
  const path = props.items.filter(hasCoordinates).map(item => [item.lat, item.lng])
  if (path.length > 1 && path.length === props.items.length) L.polyline(path, { className: 'plan-route', weight: 4, opacity: 0.85, dashArray: '8 8' }).addTo(layer)
  props.items.forEach((item, i) => {
    if (!hasCoordinates(item)) return
    const title = document.createElement('span'); title.textContent = item.title
    L.marker([item.lat, item.lng], { icon: L.divIcon({ className: 'plan-marker' + (i ? '' : ' start'), html: '<span>' + (i + 1) + '</span>', iconSize: [30, 30] }) }).bindTooltip(title).addTo(layer)
  })
  if (path.length) map.fitBounds(L.latLngBounds(path).pad(0.2), { maxZoom: 14 })
}
watch(() => props.items, draw, { deep: true })
onMounted(() => {
  map = createMap(container.value); layer = L.layerGroup().addTo(map)
  observer = new ResizeObserver(() => map.invalidateSize()); observer.observe(container.value)
  draw()
})
onBeforeUnmount(() => { observer?.disconnect(); map?.remove() })
</script>
<template><div class="map-card"><div id="planMap" ref="container" aria-label="여행 계획 경로 지도"></div></div></template>
