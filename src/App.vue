<script setup>
import { onMounted } from 'vue'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import AuthDialog from './components/AuthDialog.vue'
import AiChat from './components/AiChat.vue'
import HomeView from './views/HomeView.vue'
import { useAuth } from './stores/auth'

const { initialize } = useAuth()
onMounted(initialize)
</script>
<template>
  <SiteHeader />
  <main><HomeView /></main>
  <SiteFooter />
  <AuthDialog />
  <AiChat />
</template>
