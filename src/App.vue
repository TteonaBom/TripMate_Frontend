<script setup>
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import AuthDialog from './components/AuthDialog.vue'
import AiChat from './components/AiChat.vue'
import { kakaoErrorMessage, useAuth } from './stores/auth'
const route = useRoute()
const router = useRouter()
const { initialize, openAuth } = useAuth()
onMounted(async () => {
  initialize()
  // 카카오 로그인에 실패하고 돌아온 경우: 주소의 kakaoError 를 지우고 로그인 창에 이유를 보여 준다.
  await router.isReady()
  const code = route.query.kakaoError
  if (!code) return
  const { kakaoError, ...query } = route.query
  await router.replace({ query, hash: route.hash })
  openAuth('login', kakaoErrorMessage(code))
})
</script>
<template>
  <SiteHeader :page="route.name" />
  <main><RouterView /></main>
  <SiteFooter :page="route.name" />
  <AuthDialog />
  <AiChat />
</template>
