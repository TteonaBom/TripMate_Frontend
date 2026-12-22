import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.css'
import './assets/css/common.css'
import './assets/css/home.css'
import './assets/css/board.css'
import './assets/css/attractions.css'
import './assets/css/plans.css'
import './assets/css/ai-chat.css'
import './assets/css/recommend.css'

createApp(App).use(router).mount('#app')
