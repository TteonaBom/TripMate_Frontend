<script setup>
import { computed, inject } from 'vue'
import { favoritesKey } from '../../composables/useFavorites'

const props = defineProps({ place: { type: Object, required: true }, iconOnly: Boolean })
const favorites = inject(favoritesKey)
const saved = computed(() => favorites.ids.has(props.place.no))
const label = computed(() => saved.value ? '찜 해제' : '찜하기')
</script>

<template>
  <button type="button" class="favorite-toggle" :title="label" :aria-label="place.title + ' ' + label"
    :aria-pressed="saved" :disabled="favorites.loading || favorites.pending.has(place.no)" @click="favorites.toggle(place)">
    <i class="bi" :class="saved ? 'bi-heart-fill' : 'bi-heart'" aria-hidden="true"></i><span v-if="!iconOnly">{{ saved ? '찜 해제' : '찜' }}</span>
  </button>
</template>
<style scoped>
.favorite-toggle { background: white; border: 0; color: #565d72; white-space: nowrap; }
.favorite-toggle:is(:hover, :focus-visible, [aria-pressed="true"]) { color: #cc3054; }
.favorite-toggle:disabled { opacity: .6; }
</style>
