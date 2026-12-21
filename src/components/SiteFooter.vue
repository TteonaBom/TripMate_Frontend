<script setup>
defineProps({ page: { type: String, default: 'home' } })
const credits = {
  home: "사진: Wikimedia Commons — Basile Morin (CC BY-SA 4.0), Bernard Gagnon (CC0), Christian Bolz (CC BY-SA 4.0), Christophe95 (CC BY-SA 4.0), Weli'mi'nakwan (CC BY 2.0)",
  attractions: '배너 사진: Basile Morin, Wikimedia Commons (CC BY-SA 4.0) · 지도: © OpenStreetMap contributors',
  plans: '배너 사진: Bernard Gagnon, Wikimedia Commons (CC0) · 지도: © OpenStreetMap contributors',
  board: '배너 사진: Bernard Gagnon, Wikimedia Commons (CC0)',
}
</script>
<template>
  <footer class="site-footer"><div class="container">
    <p class="mb-1">COPYRIGHT © TTEONABOM. ALL RIGHTS RESERVED.</p>
    <p class="mb-0">Samsung SW AI Academy for Youth · 한국관광공사 TourAPI</p>
    <p class="credits">{{ credits[page] }}</p>
  </div></footer>
</template>
