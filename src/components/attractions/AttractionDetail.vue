<script setup>
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import { useAuth } from '../../stores/auth'
import { favoritesKey } from '../../composables/useFavorites'
import FavoriteButton from './FavoriteButton.vue'
import AppModal from '../AppModal.vue'
import { attractionApi } from '../../services/attractions'
import { hasCoordinates, INFO_FIELDS, toPoint, toText, TYPES } from '../../data/attractions'

const props = defineProps({ place: Object, hideMap: Boolean })
const favorites = inject(favoritesKey)
const { modal } = useAuth()
const emit = defineEmits(['close', 'show-map', 'add-to-plan'])
const info = ref(null)
const image = ref('')
const error = ref('')
let token = 0
const gallery = computed(() => [...new Set([info.value?.firstImage1 || props.place?.firstimage, info.value?.firstImage2 || props.place?.firstimage2].filter(Boolean))])
const homepage = computed(() => (toText(info.value?.homepage).match(/https?:\/\/[^\s"'<>]+/) || String(info.value?.homepage || '').match(/https?:\/\/[^\s"'<>]+/) || [])[0])
const located = computed(() => props.place && hasCoordinates(toPoint(props.place)))
const rows = computed(() => {
  const result = {}
  for (const [key, value] of Object.entries(info.value || {})) {
    const label = INFO_FIELDS[key]
    const text = label && toText(value).replace(/^(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3')
    if (text && !result[label]) result[label] = text
  }
  return result
})
watch(() => props.place, async place => {
  const current = ++token
  info.value = null; error.value = ''; image.value = place?.firstimage || ''
  if (!place) return
  try {
    const result = await attractionApi('api/attractions/' + place.no)
    if (current !== token) return
    info.value = result
    if (!image.value) image.value = gallery.value[0] || ''
  } catch (failure) { if (current === token) error.value = failure.message }
})
onBeforeUnmount(() => { token++ })
</script>
<template>
  <AppModal :open="Boolean(place) && !modal" :label="place?.title || '관광지 상세 정보'" size="modal-lg" modal-class="detail-modal" @close="emit('close')">
    <template v-if="place">
      <div class="detail-media"><img :src="image || undefined" :alt="place.title" :hidden="!image" @error="image = ''"><span class="detail-noimg"><i class="bi bi-image"></i></span><button type="button" class="btn-close btn-close-white" aria-label="닫기" @click="emit('close')"></button></div>
      <div class="modal-body">
        <div class="detail-thumbs"><template v-if="gallery.length > 1"><button v-for="(src, index) in gallery" :key="src" type="button" :class="{ active: src === image }" :aria-label="'사진 ' + (index + 1)" @click="image = src"><img :src="src" alt="" loading="lazy"></button></template></div>
        <span class="place-badge">{{ TYPES[place.contenttypeid] || '기타' }}</span><h2 class="modal-title">{{ place.title }}</h2>
        <p class="detail-addr"><i class="bi bi-geo-alt"></i><span>{{ [place.addr1, place.addr2 ?? info?.addr2].filter(Boolean).join(' ') || '주소 정보 없음' }}</span></p>
        <div class="detail-actions">
          <a v-if="located" class="btn btn-primary" :href="'https://map.kakao.com/link/to/' + encodeURIComponent(place.title) + ',' + place.mapy + ',' + place.mapx" target="_blank" rel="noopener"><i class="bi bi-sign-turn-right"></i>길찾기</a>
          <a v-if="homepage" class="btn btn-light" :href="homepage" target="_blank" rel="noopener"><i class="bi bi-globe2"></i>홈페이지</a>
          <button v-if="located && !hideMap" type="button" class="btn btn-light" @click="emit('show-map', place.no)"><i class="bi bi-map"></i>지도에서 보기</button>
          <FavoriteButton :place="place" class="btn btn-light" />
          <button type="button" class="btn btn-light" @click="emit('add-to-plan', place)"><i class="bi bi-bookmark-plus"></i>여행계획에 담기</button>
        </div>
        <p v-if="favorites.error" class="text-danger small" role="alert">{{ favorites.error }}</p>
        <h3 class="detail-sub">소개</h3><p class="detail-overview" :role="error ? 'alert' : 'status'">{{ error || (info ? toText(info.overview) || '등록된 소개 정보가 없습니다.' : '불러오는 중…') }}</p>
        <template v-if="Object.keys(rows).length"><h3 class="detail-sub">이용 안내</h3><dl class="detail-info"><template v-for="(value, label) in rows" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></template></dl></template>
      </div>
    </template>
  </AppModal>
</template>
