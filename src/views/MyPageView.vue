<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import MyFavorites from '../components/mypage/MyFavorites.vue'
import MyInvitations from '../components/mypage/MyInvitations.vue'
import AccountSettings from '../components/mypage/AccountSettings.vue'
import { useAuth } from '../stores/auth'
import { assetUrl } from '../utils/storage'

const { user, openAuth } = useAuth()
const route = useRoute()
const router = useRouter()
const sections = computed(() => [
  { key: 'favorites', icon: 'heart', title: '찜한 관광지' },
  { key: 'invites', icon: 'envelope', title: '초대와 요청' },
  { key: 'profile', icon: 'person', title: '회원정보' },
  ...(!user.value?.kakaoLogin ? [{ key: 'password', icon: 'key', title: '비밀번호 변경' }] : []),
])
const active = computed(() => sections.value.find(s => s.key === route.query.tab)?.key || 'favorites')
watch([() => user.value?.kakaoLogin, () => route.query.tab], ([kakao, tab]) => {
  if (kakao && tab === 'password') router.replace({ name: 'mypage', query: { tab: 'profile' } })
}, { immediate: true })
const waiting = ref(0)
watch(() => user.value?.id, () => { waiting.value = 0 })
</script>

<template>
  <header class="page-hero my-hero" :style="{ backgroundImage: 'url(' + assetUrl('img/hero-wolji.webp') + ')' }">
    <div class="page-hero-inner">
      <h1><template v-if="user">{{ user.name }}님의 </template>마이페이지</h1>
    </div>
  </header>
  <div v-if="!user" class="account-login">
    <p>로그인하고 찜한 관광지와 여행 초대를 확인해 보세요.</p>
    <button class="btn btn-primary rounded-pill px-4" @click="openAuth('login')">로그인</button>
  </div>
  <div v-else :key="user.id" class="container my-page">
    <nav aria-label="마이페이지 메뉴" class="my-menu">
      <RouterLink v-for="item in sections" :key="item.key" :to="{ name: 'mypage', query: { tab: item.key } }"
        :aria-current="active === item.key ? 'page' : null">
        <i :class="'bi bi-' + item.icon" aria-hidden="true"></i>
        <span>{{ item.title }}</span>
        <small v-if="item.key === 'invites' && waiting" :aria-label="'응답할 초대와 요청 ' + waiting + '건'">{{ waiting }}</small>
      </RouterLink>
    </nav>
    <MyInvitations v-show="active === 'invites'" @count="waiting = $event" />
    <MyFavorites v-if="active === 'favorites'" />
    <AccountSettings v-if="active === 'profile' || active === 'password'" :key="active" :password-mode="active === 'password'" />
  </div>
</template>

<style scoped>
.my-hero { min-height: 206px; padding: 6.25rem 1rem 3rem; background-position: center 31%; }
.my-hero::before { background: #07102e6b; }
.my-hero h1 { margin: 0; font-size: clamp(1.65rem, 3vw, 2.2rem); font-weight: 800; overflow-wrap: anywhere; }
.account-login { padding: 6rem 1rem; text-align: center; }
.my-page { max-width: 1104px; padding-bottom: 6rem; min-height: 58vh; }
.my-menu { display: flex; gap: 2.5rem; border-bottom: 1px solid #e2e5ef; margin-bottom: 2rem; }
.my-menu a { display: flex; align-items: center; gap: .45rem; position: relative; padding: 1.15rem .25rem;
  color: #60667a; text-decoration: none; font-weight: 650; }
.my-menu a:is([aria-current], :hover) { color: var(--trip-dark); }
.my-menu [aria-current]::after { content: ''; position: absolute; inset: auto 0 -1px; height: 3px; background: var(--trip); }
.my-menu small { padding: .1rem .4rem; border-radius: 1rem; font-size: .75rem; color: white; background: var(--trip-dark); }
.my-page :deep(h2) { font-size: 1.4rem; font-weight: 800; margin: 0; letter-spacing: -.025em; }
.my-page :deep(:focus-visible) { outline: 3px solid var(--trip); outline-offset: 3px; }
@media (max-width: 767px) {
  .my-hero { min-height: 190px; padding: 6rem 1rem 3rem; background-position: center 48%; }
  .my-menu { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 0; margin-bottom: 1.7rem; }
  .my-menu a { flex-direction: column; gap: .25rem; padding: .9rem 0; font-size: clamp(.72rem, 3.3vw, .88rem); }
  .my-menu i { font-size: 1.15rem; }
  .my-menu small { position: absolute; top: .4rem; left: 57%; }
  .my-page :deep(h2) { font-size: 1.25rem; }
}
</style>
