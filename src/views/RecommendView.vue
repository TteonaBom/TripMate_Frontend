<script setup>
import RecommendSection from '../components/home/RecommendSection.vue'
import { assetUrl } from '../utils/storage'
</script>

<template>
  <header class="page-hero" :style="{ backgroundImage: 'url(' + assetUrl('img/jeonju.webp') + ')' }">
    <div class="page-hero-inner"><p class="page-hero-eyebrow">RECOMMEND</p><h1>추천 여행지</h1><p>게임으로 여행지를 뽑거나 영상 속 코스와 TripMate 추천 여행지를 둘러보세요.</p></div>
  </header>
  <RecommendSection />
</template>
