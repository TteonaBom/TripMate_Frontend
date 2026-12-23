<script setup>
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import AuthDialog from './components/AuthDialog.vue'
import AiChat from './components/AiChat.vue'
import DraftNotice from './components/DraftNotice.vue'
import { kakaoErrorMessage, useAuth } from './stores/auth'
const route = useRoute()
const router = useRouter()
const { initialize, openAuth, user } = useAuth()
onMounted(async () => {
  const ready = initialize()
  // 카카오 로그인에 실패하고 돌아온 경우: 주소의 kakaoError 를 지우고 로그인 창에 이유를 보여 준다.
  await router.isReady()
  const invite = new URLSearchParams(route.hash.slice(1)).get('invite')
  if (invite) {
    sessionStorage.setItem('tripInvite', invite)
    await router.replace({ name: 'plans', query: { invitation: '1' } })
  }
  await ready
  if (sessionStorage.getItem('tripInvite') && user.value && !route.query.invitation) {
    await router.replace({ name: 'plans', query: { invitation: '1' } })
  }
  const code = route.query.kakaoError
  if (!code) {
    if (sessionStorage.getItem('tripInvite') && !user.value) openAuth('login', '초대를 확인하려면 로그인해 주세요.')
    return
  }
  const { kakaoError, ...query } = route.query
  await router.replace({ query, hash: route.hash })
  openAuth('login', kakaoErrorMessage(code))
})
</script>
<template>
  <SiteHeader :page="route.name" />
  <!-- 추천 여행지는 뒤로 가기로 돌아왔을 때 보던 탭·채널·코스 목록이 그대로 있도록 화면을 유지한다. -->
  <main><RouterView v-slot="{ Component }"><KeepAlive include="RecommendView"><component :is="Component" /></KeepAlive></RouterView></main>
  <SiteFooter :page="route.name" />
  <AuthDialog />
  <AiChat />
  <DraftNotice />
</template>
