<script setup>
import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { attractionApi } from '../../services/attractions'

const router = useRouter()
const areas = ref([])
const districts = ref([])
const area = ref('')
const district = ref('')
const keyword = ref('')
const districtHint = ref('시군구 전체')
const areaHint = ref('전국')

onMounted(async () => {
  try {
    areas.value = await attractionApi('api/sidos')
  } catch {
    areaHint.value = '지역 조회 실패'
  }
})

watch(area, async (value, _, onCleanup) => {
  district.value = ''
  districts.value = []
  districtHint.value = '시군구 전체'
  if (!value) return
  let current = true
  onCleanup(() => { current = false })
  districtHint.value = '불러오는 중…'
  try {
    const list = await attractionApi('api/sidos/' + encodeURIComponent(value) + '/guguns')
    if (current) {
      districts.value = list
      districtHint.value = '시군구 전체'
    }
  } catch {
    if (current) districtHint.value = '시군구 조회 실패'
  }
})

function search() {
  const query = {}
  if (area.value) query.area = area.value
  if (district.value) query.sigungu = district.value
  if (keyword.value.trim()) query.q = keyword.value.trim()
  router.push({ name: 'attractions', query })
}
</script>

<template>
  <form class="quick-search" role="search" aria-label="관광지 빠른 검색" @submit.prevent="search">
    <label>
      <i class="bi bi-geo-alt" aria-hidden="true"></i>
      <span>시도</span>
      <select v-model="area" name="area">
        <option value="">{{ areaHint }}</option>
        <option v-for="item in areas" :key="item.sidoCode" :value="String(item.sidoCode)">{{ item.sidoName }}</option>
      </select>
    </label>
    <label>
      <i class="bi bi-map" aria-hidden="true"></i>
      <span>시군구</span>
      <select v-model="district" name="sigungu" :disabled="!districts.length">
        <option value="">{{ districtHint }}</option>
        <option v-for="item in districts" :key="item.gugunCode" :value="String(item.gugunCode)">{{ item.gugunName }}</option>
      </select>
    </label>
    <label>
      <i class="bi bi-search" aria-hidden="true"></i>
      <span>관광지 검색</span>
      <input v-model="keyword" name="q" type="search" placeholder="장소나 키워드를 입력하세요" maxlength="30">
    </label>
    <button type="submit" class="btn btn-primary">관광지 찾기<i class="bi bi-arrow-right" aria-hidden="true"></i></button>
  </form>
</template>
