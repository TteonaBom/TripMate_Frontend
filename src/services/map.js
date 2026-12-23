import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'

// MarkerCluster는 Leaflet의 전역 객체에 확장 기능을 등록하는 플러그인입니다.
let ready
export function loadMapLibrary() {
  if (!ready) {
    window.L = L
    ready = import('leaflet.markercluster').then(() => L)
  }
  return ready
}

export function createMap(element) {
  const map = L.map(element, { scrollWheelZoom: false }).setView([36.3, 127.8], 7)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    // OSM 타일 요청에는 사이트 출처만 전달한다. 검색어나 초대 링크는 보내지 않는다.
    referrerPolicy: 'strict-origin',
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    maxZoom: 19,
  }).addTo(map)
  map.on('focus', () => map.scrollWheelZoom.enable())
  map.on('blur', () => map.scrollWheelZoom.disable())
  return map
}
export default L
