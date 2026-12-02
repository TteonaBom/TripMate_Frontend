<script setup>
import { onMounted } from 'vue'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import AuthDialog from './components/AuthDialog.vue'
import AiChat from './components/AiChat.vue'
import HomeView from './views/HomeView.vue'
import BoardView from './views/BoardView.vue'

const page = location.pathname.endsWith('/board.html') ? 'board' : 'home'
import { useAuth } from './stores/auth'

const { initialize } = useAuth()
onMounted(initialize)
</script>
<template>
  <SiteHeader :page="page" />
  <main><BoardView v-if="page === 'board'" /><HomeView v-else /></main>
  <SiteFooter :page="page" />
  <AuthDialog />
  <AiChat />
</template>
