<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L, { createMap, loadMapLibrary } from '../../services/map'
import { hasCoordinates, toPoint } from '../../data/attractions'

const props = defineProps({ places: { type: Array, default: () => [] }, selectedNo: Number, plannedNos: { type: Array, default: () => [] }, origin: Object })
const emit = defineEmits(['focus', 'detail', 'toggle-plan'])
const container = ref(null)
const error = ref('')
let map, cluster, originMarker, observer
let disposed = false
let firstNo
const markers = new Map()
const planButtons = new Map()
const pin = active => L.divIcon({ className: 'trip-marker' + (active ? ' active' : ''), html: '<i class="bi bi-geo-alt-fill"></i>', iconSize: [30, 30], iconAnchor: [15, 30], popupAnchor: [0, -28] })

function render() {
  if (!map) return
  cluster.clearLayers(); markers.clear(); planButtons.clear()
  for (const place of props.places) {
    const point = toPoint(place)
    if (!hasCoordinates(point)) continue
    const content = document.createElement('div')
    const title = document.createElement('b'); title.textContent = place.title
    const address = document.createElement('span'); address.textContent = place.addr1
    const actions = document.createElement('span'); actions.className = 'popup-actions'
    const detail = document.createElement('button'); detail.type = 'button'; detail.className = 'popup-detail'; detail.textContent = '상세 정보'
    detail.addEventListener('click', () => emit('detail', place))
    const plan = document.createElement('button'); plan.type = 'button'; plan.className = 'popup-detail'
    plan.addEventListener('click', () => emit('toggle-plan', place))
    planButtons.set(place.no, plan)
    actions.append(detail, plan); content.append(title, address, actions)
    const marker = L.marker([point.lat, point.lng], { icon: pin(place.no === props.selectedNo) }).bindPopup(content).on('click', () => emit('focus', place.no))
    markers.set(place.no, marker); cluster.addLayer(marker)
  }
  updatePlanButtons()
  if (markers.size && firstNo !== props.places[0]?.no) map.fitBounds(cluster.getBounds(), { padding: [30, 30], maxZoom: 14 })
  firstNo = props.places[0]?.no
}
function updatePlanButtons() { for (const [no, button] of planButtons) button.textContent = props.plannedNos.includes(no) ? '담김 · 계획에서 빼기' : '계획에 담기' }
function focus(no) {
  const marker = markers.get(no)
  if (!marker) return
  cluster.zoomToShowLayer(marker, () => {
    if (disposed) return
    map.setView(marker.getLatLng(), Math.max(map.getZoom(), 15)); marker.openPopup()
  })
}
function renderOrigin() {
  originMarker?.remove(); originMarker = null
  if (!map || !props.origin) return
  originMarker = L.circleMarker([props.origin.lat, props.origin.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#f08a4b', fillOpacity: 1 }).addTo(map)
  const label = document.createElement('span'); label.textContent = props.origin.label
  originMarker.bindTooltip(label)
}
watch(() => props.places, render)
watch(() => props.plannedNos, updatePlanButtons)
watch(() => props.selectedNo, no => { for (const [id, marker] of markers) marker.setIcon(pin(id === no)) })
watch(() => props.origin, renderOrigin)
onMounted(async () => {
  try {
    await loadMapLibrary()
    if (disposed) return
    map = createMap(container.value)
    cluster = L.markerClusterGroup({
      showCoverageOnHover: false, maxClusterRadius: 50,
      iconCreateFunction: group => {
        const count = group.getChildCount()
        const size = count < 10 ? 36 : count < 50 ? 44 : 52
        return L.divIcon({ className: 'trip-cluster', html: '<span>' + count + '</span>', iconSize: [size, size] })
      },
    }).addTo(map)
    observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(container.value)
    render(); renderOrigin()
  } catch { error.value = '지도를 불러올 수 없습니다. 관광지 목록에서 상세 정보를 확인해 주세요.' }
})
onBeforeUnmount(() => { disposed = true; observer?.disconnect(); map?.remove(); markers.clear(); planButtons.clear() })
defineExpose({ focus, center: () => map?.getCenter() || { lat: 36.3, lng: 127.8 }, scrollIntoView: () => container.value?.scrollIntoView({ behavior: 'smooth', block: 'center' }) })
</script>

<template><div class="map-card"><div id="map" ref="container" aria-label="관광지 지도"><p v-if="error" class="list-empty error" role="alert">{{ error }}</p></div></div></template>
