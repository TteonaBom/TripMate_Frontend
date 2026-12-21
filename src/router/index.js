import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', alias: '/index.html', name: 'home', component: () => import('../views/HomeView.vue'), meta: { title: '홈', description: '한국관광공사 공공데이터로 전국 관광지·숙박·음식점을 지도에서 찾고, 여행 이야기를 나누는 떠나봄.' } },
    { path: '/attractions.html', name: 'attractions', component: () => import('../views/AttractionsView.vue'), meta: { title: '지역별 관광지', description: '시·도와 테마, 키워드로 전국 관광지를 검색하고 지도와 통계로 한눈에 확인하세요.' } },
    { path: '/plans.html', name: 'plans', component: () => import('../views/PlansView.vue'), meta: { title: '여행계획', description: '여행 일정과 경비를 기록하고 담아 둔 관광지의 방문 순서를 정해 보세요.' } },
    { path: '/board.html', name: 'board', component: () => import('../views/BoardView.vue'), meta: { title: '여행정보 공유', description: '다녀온 여행지의 꿀팁과 후기를 다른 여행자들과 나누는 떠나봄 게시판.' } },
    { path: '/youtube.html', name: 'youtube', component: () => import('../views/YoutubeView.vue'), meta: { title: '유튜브 추천 코스', description: '여행 유튜브 영상의 설명란과 댓글에서 방문 코스를 뽑아 관광지와 지도로 보여 주는 떠나봄.' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior(to, from, saved) {
    if (to.hash) return { el: to.hash, top: 80, behavior: 'smooth' }
    if (to.path === from.path) return false
    return saved || { top: 0 }
  },
})
router.afterEach(to => {
  document.title = '떠나봄 | ' + to.meta.title
  document.querySelector('meta[name="description"]')?.setAttribute('content', to.meta.description)
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title)
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', to.meta.description)
})
