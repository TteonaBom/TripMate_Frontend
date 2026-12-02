<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useAuth } from '../stores/auth'

defineProps({ page: { type: String, default: 'home' } })
const { user, openAuth, logout } = useAuth()
const expanded = ref(false)
const scrolled = ref(false)
const onScroll = () => { scrolled.value = window.scrollY > 40 }
onMounted(() => { onScroll(); window.addEventListener('scroll', onScroll, { passive: true }) })
onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
</script>

<template>
  <nav class="navbar navbar-expand-md fixed-top navbar-overlay" :class="{ scrolled }" aria-label="주 메뉴">
    <div class="container">
      <a class="navbar-brand" href="index.html">떠나봄</a>
      <button type="button" class="navbar-toggler" aria-controls="nav" :aria-expanded="expanded" aria-label="메뉴" @click="expanded = !expanded"><span class="navbar-toggler-icon"></span></button>
      <div id="nav" class="collapse navbar-collapse" :class="{ show: expanded }">
        <ul class="navbar-nav ms-auto align-items-md-center">
          <li class="nav-item"><a class="nav-link" :class="{ active: page === 'attractions' }" href="attractions.html">지역별 관광지</a></li>
          <li class="nav-item"><a class="nav-link" :class="{ active: page === 'board' }" href="board.html">여행정보 공유</a></li>
          <template v-if="!user">
            <li class="nav-item"><button type="button" class="nav-link btn" @click="openAuth('signup')">회원가입</button></li>
            <li class="nav-item"><button type="button" class="nav-link btn" @click="openAuth('login')">로그인</button></li>
          </template>
          <template v-else>
            <li class="nav-item"><button type="button" class="nav-link btn" @click="openAuth('profile')">{{ user.name }}님</button></li>
            <li class="nav-item"><button type="button" class="nav-link btn" @click="logout">로그아웃</button></li>
          </template>
        </ul>
      </div>
    </div>
  </nav>
</template>
