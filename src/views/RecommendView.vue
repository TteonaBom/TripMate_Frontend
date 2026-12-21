<script setup>
import RecommendSection from '../components/home/RecommendSection.vue'
import { assetUrl } from '../utils/storage'
</script>

<template>
  <header class="page-hero" :style="{ backgroundImage: 'url(' + assetUrl('img/jeonju.webp') + ')' }">
    <div class="page-hero-inner"><p class="page-hero-eyebrow">RECOMMEND</p><h1>추천 여행지</h1><p>TripMate 추천부터 여행 유튜버·예능에 나온 코스까지, 이번 여행지를 골라 보세요.</p></div>
  </header>
  <RecommendSection />
</template>
