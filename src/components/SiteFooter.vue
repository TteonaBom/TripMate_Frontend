<script setup>
defineProps({ page: { type: String, default: 'home' } })
</script>

<template>
  <footer class="site-footer">
    <div class="container">
      <p class="mb-1">COPYRIGHT © TripMate. ALL RIGHTS RESERVED.</p>
      <p class="mb-0">Samsung SW AI Academy for Youth · 한국관광공사 TourAPI</p>
      <p v-if="page === 'attractions' || page === 'plans'" class="credits">지도: © OpenStreetMap contributors</p>
    </div>
  </footer>
</template>
