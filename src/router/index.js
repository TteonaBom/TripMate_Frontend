import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/mypage.html', alias: '/mypage', name: 'mypage', component: () => import('../views/MyPageView.vue'), meta: { title: '마이페이지', description: '찜한 관광지를 여행계획에 담고 초대와 회원정보를 관리하세요.' } },
    { path: '/', alias: '/index.html', name: 'home', component: () => import('../views/HomeView.vue'), meta: { title: '홈', description: '한국관광공사 공공데이터로 전국 관광지·숙박·음식점을 지도에서 찾고, 여행 이야기를 나누는 TripMate.' } },
    { path: '/attractions.html', name: 'attractions', component: () => import('../views/AttractionsView.vue'), meta: { title: '지역별 관광지', description: '시·도와 테마, 키워드로 전국 관광지를 검색하고 지도와 통계로 한눈에 확인하세요.' } },
    { path: '/recommend.html', name: 'recommend', component: () => import('../views/RecommendView.vue'), meta: { title: '추천 여행지', description: '지도 다트와 룰렛으로 여행지를 뽑거나 영상 속 여행 코스를 둘러보세요.' } },
    { path: '/plans.html', name: 'plans', component: () => import('../views/PlansView.vue'), meta: { title: '여행계획', description: '여행 일정과 경비를 기록하고 담아 둔 관광지의 방문 순서를 정해 보세요.' } },
    { path: '/board.html', name: 'board', component: () => import('../views/BoardView.vue'), meta: { title: '여행정보 공유', description: '다녀온 여행지의 꿀팁과 후기를 다른 여행자들과 나누는 TripMate 게시판.' } },
    // 유튜브 추천 코스는 "추천 여행지" 페이지(여행 유튜버·예능 탭)로 옮겼다.
    { path: '/youtube.html', redirect: '/recommend.html' },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior(to, from, saved) {
    if (to.hash) return { el: to.hash, top: 80, behavior: 'smooth' }
    if (to.path === from.path) return false
    return saved || { top: 0 }
  },
})
router.afterEach(to => {
  document.title = 'TripMate | ' + to.meta.title
  document.querySelector('meta[name="description"]')?.setAttribute('content', to.meta.description)
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', document.title)
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', to.meta.description)
})
