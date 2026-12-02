<script setup>
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import AuthDialog from './components/AuthDialog.vue'
import AiChat from './components/AiChat.vue'
import { useAuth } from './stores/auth'
const route = useRoute()
const { initialize } = useAuth()
onMounted(initialize)
</script>
<template>
  <SiteHeader :page="route.name" />
  <main><RouterView /></main>
  <SiteFooter :page="route.name" />
  <AuthDialog />
  <AiChat />
</template>
