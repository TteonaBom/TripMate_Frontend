<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuth } from '../stores/auth'

defineProps({ page: { type: String, default: 'home' } })
const { user, openAuth, logout } = useAuth()
const expanded = ref(false)
const route = useRoute()
watch(() => route.fullPath, () => { expanded.value = false })
const scrolled = ref(false)
const onScroll = () => { scrolled.value = window.scrollY > 40 }
onMounted(() => { onScroll(); window.addEventListener('scroll', onScroll, { passive: true }) })
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <nav class="navbar navbar-expand-md fixed-top navbar-overlay" :class="{ scrolled }" aria-label="주 메뉴" @keydown.esc="expanded = false">
    <div class="container">
      <RouterLink class="navbar-brand" to="/">TripMate</RouterLink>
      <button type="button" class="navbar-toggler" aria-controls="nav" :aria-expanded="expanded" aria-label="메뉴" @click="expanded = !expanded"><span class="navbar-toggler-icon"></span></button>
      <div id="nav" class="collapse navbar-collapse" :class="{ show: expanded }">
        <ul class="navbar-nav ms-auto align-items-md-center">
          <li class="nav-item"><RouterLink class="nav-link" :class="{ active: page === 'attractions' }" to="/attractions.html">지역별 관광지</RouterLink></li>
          <li class="nav-item"><RouterLink class="nav-link" :class="{ active: page === 'recommend' }" to="/recommend.html">추천 여행지</RouterLink></li>
          <li class="nav-item"><RouterLink class="nav-link" :class="{ active: page === 'plans' }" to="/plans.html">여행계획</RouterLink></li>
          <li class="nav-item"><RouterLink class="nav-link" :class="{ active: page === 'board' }" to="/board.html">여행정보 공유</RouterLink></li>
          <template v-if="!user">
            <li class="nav-item"><button type="button" class="nav-link btn" @click="openAuth('signup')">회원가입</button></li>
            <li class="nav-item"><button type="button" class="nav-link btn" @click="openAuth('login')">로그인</button></li>
          </template>
          <template v-else>
            <li class="nav-item"><RouterLink class="nav-link user-link" :class="{ active: page === 'mypage' }" to="/mypage.html" :aria-label="user.name + '님 마이페이지'" title="마이페이지" @click="expanded = false"><i class="bi bi-person-circle me-1" aria-hidden="true"></i>{{ user.name }}님</RouterLink></li>
            <li class="nav-item"><button type="button" class="nav-link btn" @click="logout">로그아웃</button></li>
          </template>
        </ul>
      </div>
    </div>
  </nav>
</template>
<style scoped>
.user-link { max-width: 10rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (min-width: 768px) and (max-width: 991px) {
  .user-link { max-width: 6.5rem; }
}
</style>
