import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import { getGameRegions } from '../services/attractions'

const fullNames = {
  서울: '서울특별시', 부산: '부산광역시', 인천: '인천광역시', 대전: '대전광역시',
  대구: '대구광역시', 광주: '광주광역시', 울산: '울산광역시', 세종: '세종특별자치시', 제주도: '제주특별자치도',
}

export function groupRegions(rows) {
  const provinces = new Map()
  for (const { sidoCode, sidoName, gugunCode, gugunName } of rows) {
    if (!provinces.has(sidoCode)) {
      provinces.set(sidoCode, { code: sidoCode, name: fullNames[sidoName] || sidoName, districts: [] })
    }
    const { districts } = provinces.get(sidoCode)
    if (!districts.some(d => d.code === gugunCode)) districts.push({ code: gugunCode, name: gugunName })
  }
  return [...provinces.values()]
}

export function connectMap(provinces, atlas) {
  for (const province of provinces) {
    const shape = atlas[province.code]
    if (!shape) return false
    province.shape = shape
    const used = new Set()
    for (const district of province.districts) {
      // 테스트 DB처럼 검색 코드가 다르면 같은 시도 안에서만 이름을 대조한다.
      const byCode = shape.districts[district.code]
      const boundary = byCode?.name === district.name ? byCode
        : Object.values(shape.districts).find(d => d.name === district.name)
      if (!boundary || used.has(boundary)) return false
      district.shape = boundary
      used.add(boundary)
    }
  }
  return true
}

export function useRegionGame(initialMode) {
  const mode = ref(initialMode)
  const stage = ref(null)
  const phase = ref('loading')
  const provinces = shallowRef([])
  const atlas = shallowRef(null)
  const province = shallowRef(null)
  const district = shallowRef(null)
  // 단일 후보 자동 확정 시에도 처음 돌린 원판과 당첨 위치를 유지한다.
  const options = computed(() => province.value?.districts.length > 1 ? province.value.districts : provinces.value)
  const round = ref(0)
  const controller = new AbortController()

  async function load() {
    phase.value = 'loading'
    try {
      provinces.value = groupRegions(await getGameRegions(controller.signal))
    } catch {
      phase.value = 'error'
      return
    }
    if (controller.signal.aborted) return
    if (!provinces.value.length) {
      phase.value = 'empty'
      return
    }
    if (mode.value === 'dart') {
      try {
        atlas.value = (await import('../data/game-map.json')).default
        if (!connectMap(provinces.value, atlas.value)) {
          phase.value = 'mapError'
          return
        }
      } catch {
        phase.value = 'mapError'
        return
      }
    }
    phase.value = 'ready'
  }

  function switchToRoulette() {
    mode.value = 'roulette'
    phase.value = 'ready'
  }

  async function draw() {
    if (phase.value !== 'ready' || !stage.value) return
    phase.value = 'playing'
    const index = Math.floor(Math.random() * options.value.length)
    const winner = options.value[index]
    await stage.value.play(index)
    if (controller.signal.aborted) return
    if (!province.value) {
      province.value = winner
      if (winner.districts.length === 1) district.value = winner.districts[0]
      else round.value++
    } else {
      district.value = winner
    }
    phase.value = district.value ? 'result' : 'ready'
  }

  function reset(nationwide) {
    district.value = null
    if (nationwide) province.value = null
    round.value++
    phase.value = 'ready'
  }

  onBeforeUnmount(() => controller.abort())
  load()
  return { mode, stage, phase, atlas, province, district, options, round, load, switchToRoulette, draw, reset }
}
