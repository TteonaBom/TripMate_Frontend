<script setup>
import { onBeforeUnmount, ref } from 'vue'

const photos = defineModel({ type: Array, required: true })
defineProps({ disabled: Boolean })
const LIMIT = 5
const input = ref(null)
const error = ref('')
const previews = new Set()

function add(event) {
  const files = Array.from(event.target.files)
  event.target.value = ''
  error.value = ''
  if (files.length + photos.value.length > LIMIT) {
    error.value = `사진은 최대 5장까지 첨부할 수 있어요. ${LIMIT - photos.value.length}장 이하로 다시 선택해 주세요.`
    return
  }
  if (files.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
    error.value = 'JPG, PNG, WebP 사진만 선택해 주세요.'
    return
  }
  if (files.some(file => !file.size || file.size > 10 * 1024 * 1024)) {
    error.value = '빈 파일을 제외하고 한 장당 10MB 이하인 사진을 선택해 주세요.'
    return
  }
  photos.value = [...photos.value, ...files.map(file => {
    const src = URL.createObjectURL(file)
    previews.add(src)
    return { src, file }
  })]
}
function remove(index) {
  const { src } = photos.value[index]
  if (previews.delete(src)) URL.revokeObjectURL(src)
  photos.value = photos.value.filter((_, i) => i !== index)
  error.value = ''
}
onBeforeUnmount(() => previews.forEach(src => URL.revokeObjectURL(src)))
</script>

<template>
  <div class="review-photos" role="group" aria-label="여행 사진">
    <div class="photo-heading">
      <span>사진 <strong aria-live="polite">{{ photos.length }} / {{ LIMIT }}</strong></span>
      <input ref="input" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden
        :disabled="disabled || photos.length >= LIMIT" @change="add">
      <button type="button" class="photo-add" :disabled="disabled || photos.length >= LIMIT" @click="input.click()">
        <i class="bi bi-images" aria-hidden="true"></i> 사진 추가
      </button>
    </div>
    <div v-if="photos.length" class="photo-strip">
      <div v-for="(photo, index) in photos" :key="photo.src" class="photo-preview">
        <img :src="photo.src" :alt="'첨부 사진 ' + (index + 1)">
        <button type="button" :disabled="disabled" :aria-label="'사진 ' + (index + 1) + ' 삭제'" @click="remove(index)">
          <i class="bi bi-x-lg" aria-hidden="true"></i>
        </button>
      </div>
    </div>
    <p class="photo-help">JPG, PNG, WebP · 한 장당 10MB 이하</p>
    <p v-if="photos.length" class="photo-help">사진 원본이 공개됩니다. 공유하고 싶지 않은 위치 정보는 미리 지워 주세요.</p>
    <p v-if="error" class="text-danger small mb-0" role="alert">{{ error }}</p>
  </div>
</template>
