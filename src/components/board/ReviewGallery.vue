<script setup>
import { computed, ref } from 'vue'
import { photoUrl } from '../../stores/posts'

const props = defineProps({ post: { type: Object, required: true } })
const images = computed(() => props.post.photos.map(id => photoUrl(props.post.no, id)))
const selected = ref(0)
</script>

<template>
  <div class="review-gallery" role="group" aria-label="여행 사진">
    <a :href="images[selected]" target="_blank" rel="noopener" title="원본 사진 새 창에서 보기">
      <img :src="images[selected]" :alt="post.title + ' 사진 ' + (selected + 1)">
    </a>
    <div v-if="images.length > 1" class="photo-strip">
      <button v-for="(src, index) in images" :key="src" type="button" :aria-pressed="selected === index"
        :aria-label="'사진 ' + (index + 1) + ' 보기'" @click="selected = index">
        <img :src="src" alt="">
      </button>
    </div>
  </div>
</template>
