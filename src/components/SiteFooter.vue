<script setup>
defineProps({ page: { type: String, default: 'home' } })
const credits = {
  home: "사진: Wikimedia Commons — Basile Morin (CC BY-SA 4.0), Bernard Gagnon (CC0), Christian Bolz (CC BY-SA 4.0), Christophe95 (CC BY-SA 4.0), Weli'mi'nakwan (CC BY 2.0)",
  attractions: '배너 사진: Basile Morin, Wikimedia Commons (CC BY-SA 4.0) · 지도: © OpenStreetMap contributors',
  plans: '배너 사진: 한국관광공사 TourAPI',
  board: '배너 사진: 한국관광공사 TourAPI',
}
</script>
<template>
  <footer class="site-footer"><div class="container">
    <p class="mb-1">COPYRIGHT © TripMate. ALL RIGHTS RESERVED.</p>
    <p class="mb-0">Samsung SW AI Academy for Youth · 한국관광공사 TourAPI</p>
    <p class="credits">
      {{ credits[page] }}
      <template v-if="page === 'mypage'">
        <a class="link-light" href="https://commons.wikimedia.org/wiki/File:Water_reflection_of_Donggung_Palace_in_Wolji_Pond_at_blue_hour_in_Gyeongju_South_Korea.jpg">경주 동궁과 월지 (Basile Morin)</a> 사진을
        <a class="link-light" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>에 따라 크기를 줄이고 WebP로 변환해 사용했습니다.
      </template>
      <template v-if="page === 'home'">
        · <a class="link-light" href="https://commons.wikimedia.org/wiki/File:Hongjecheon_Artificial_Waterfall_2023-10-31.jpg">홍제천 인공폭포 (Huntsmanleader, CC0)</a>
        <br>
        <a class="link-light" href="https://commons.wikimedia.org/wiki/File:Water_reflection_of_Donggung_Palace_in_Wolji_Pond_at_blue_hour_in_Gyeongju_South_Korea.jpg">동궁과 월지 (Basile Morin)</a>,
        <a class="link-light" href="https://commons.wikimedia.org/wiki/File:Seoraksan_National_Park_panorama_2.jpg">설악산 (kallerna)</a> 사진은
        <a class="link-light" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>에 따라 크기를 줄이고 WebP로 변환해 사용했습니다.
        <br>한국관광공사 TourAPI 제공 사진
      </template>
      <template v-if="page === 'plans' || page === 'home'">
        · <a class="link-light" href="https://korean.visitkorea.or.kr/detail/ms_detail.do?cotid=825154bb-8664-4228-bde8-4a8e9b1f5239">앞산 해넘이전망대</a>
        <template v-if="page === 'plans'"> · 지도: © OpenStreetMap contributors</template>
      </template>
      <template v-if="page === 'board' || page === 'home'">
        · <a class="link-light" href="https://korean.visitkorea.or.kr/detail/ms_detail.do?cotid=5f2eb559-0e6e-432b-91f7-deef82ba10ad">친환경 스카이웨이 전망대(이바구길)</a>
      </template>
    </p>
  </div></footer>
</template>
