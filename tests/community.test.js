import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { cleanup, click, input, jsonResponse, mount, settle, submit } from './helpers'

beforeEach(() => {
  vi.resetModules(); localStorage.clear()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 200)))
  window.matchMedia = vi.fn(() => ({ matches: true }))
  HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
async function setupBoard(posts, member = null) {
  localStorage.setItem('posts', JSON.stringify(posts))
  if (member) localStorage.setItem('session', JSON.stringify(member))
  const { default: BoardView } = await import('../src/views/BoardView.vue')
  return mount(BoardView)
}
it('저장된 게시글의 검색·정렬·페이지 이동을 처리한다', async () => {
  const posts = Array.from({ length: 12 }, (_, i) => ({ no: i + 1, title: '여행 후기 ' + (i + 1), author: i === 0 ? 'owner' : 'guest', content: '내용', hits: i === 0 ? 100 : 0, date: '2026-01-01' }))
  await setupBoard(posts)
  expect(document.querySelectorAll('tbody tr')).toHaveLength(10)
  await click('2')
  expect(document.querySelectorAll('tbody tr')).toHaveLength(2)
  await input('[aria-label="정렬"]', 'hits', 'change')
  expect(document.querySelector('tbody .post-title').textContent).toBe('여행 후기 1')
  await input('[aria-label="검색어"]', '여행 후기 12')
  await submit('.board-search')
  expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  expect(document.querySelector('.post-title').textContent).toBe('여행 후기 12')
})
it('작성자만 글을 수정·삭제할 수 있고 텍스트를 HTML로 실행하지 않는다', async () => {
  await setupBoard([{ no: 1, title: '<img src=x onerror=alert(1)>', content: '<script>alert(1)</script>', author: 'owner', hits: 0, date: '2026-01-01' }], { id: 'owner', name: '작성자' })
  document.querySelector('tbody tr').click(); await settle()
  expect(document.querySelector('.post-content script')).toBeNull()
  expect(document.querySelector('.post-content').textContent).toContain('<script>')
  await click('글수정')
  expect(document.body.style.overflow).toBe('hidden')
  await input('#postSubject', '수정한 여행 이야기')
  await submit('[role="dialog"] form')
  expect(document.body.style.overflow).toBe('')
  expect(JSON.parse(localStorage.getItem('posts'))[0].title).toBe('수정한 여행 이야기')
  document.querySelector('tbody tr').click(); await settle()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  await click('글삭제')
  expect(JSON.parse(localStorage.getItem('posts'))).toEqual([])
})
it('다른 사람의 글에는 수정·삭제 버튼이 없다', async () => {
  await setupBoard([{ no: 1, title: '다른 사람의 글', content: '내용', author: 'other', hits: 0, date: '2026-01-01' }], { id: 'owner', name: '작성자' })
  document.querySelector('tbody tr').click(); await settle()
  expect(document.querySelector('[role="dialog"]').textContent).not.toContain('글수정')
  expect(JSON.parse(localStorage.getItem('posts'))[0].hits).toBe(1)
})
async function setupHome() {
  const { default: HomeView } = await import('../src/views/HomeView.vue')
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: HomeView },
    ...['attractions', 'recommend', 'plans', 'board'].map(name => ({
      name, path: '/' + name + '.html', component: { template: '<div />' },
    })),
  ] })
  await router.push('/'); await router.isReady()
  await mount(HomeView, { plugins: [router] })
  return router
}
it('홈의 풍경을 넘기면 사진과 장소명, 지역별 관광지 링크가 함께 바뀐다', async () => {
  const router = await setupHome()
  const checkPhoto = (file, place, query) => {
    expect(document.querySelector('.cover-images .showing').getAttribute('src')).toBe('/img/' + file)
    const link = document.querySelector('.photo-controls a')
    expect(link.textContent.trim()).toBe(place)
    const target = router.resolve(link.getAttribute('href'))
    expect(target.name).toBe('attractions')
    expect(target.query).toEqual(query)
    expect(target.hash).toBe('#results')
  }
  const waterfall = { area: '1', sigungu: '14', q: '홍제천인공폭포' }
  checkPhoto('hero-hongjecheon.webp', '서울 홍제천 인공폭포', waterfall)
  document.querySelector('[aria-label="다음 풍경"]').click()
  await settle()
  checkPhoto('hero-wolji.webp', '경주 동궁과 월지', { area: '35', sigungu: '2', q: '동궁과 월지' })
  document.querySelector('[aria-label="이전 풍경"]').click()
  await settle()
  checkPhoto('hero-hongjecheon.webp', '서울 홍제천 인공폭포', waterfall)
  document.querySelector('[aria-label="이전 풍경"]').click()
  await settle()
  checkPhoto('hero-seorak.webp', '강원 설악산', { area: '32', sigungu: '5', q: '설악산' })
  document.querySelector('[aria-label="이전 풍경"]').click()
  await settle()
  checkPhoto('hero-seoul.webp', '서울 경복궁', { area: '1', sigungu: '23', q: '경복궁' })
  document.querySelector('.photo-controls a').click()
  await settle()
  expect(router.currentRoute.value.query).toEqual({ area: '1', sigungu: '23', q: '경복궁' })
})
it('홈은 각 페이지를 소개하고 사진첩과 게시판으로 연결한다', async () => {
  const router = await setupHome()
  expect(Array.from(document.querySelectorAll('.scene-link'), link => link.getAttribute('href')))
    .toEqual(['/attractions.html', '/recommend.html', '/plans.html', '/board.html'])
  const [regions, picks, plans, stories] = document.querySelectorAll('.scenes > section')
  expect(regions.querySelector('h2').textContent).toContain('지역별 관광지')
  expect(regions.querySelector('.pick-photo').getAttribute('href')).toBe('/attractions.html?area=39')
  expect(picks.querySelector('h2').textContent).toContain('추천 여행지')
  expect(picks.querySelector('.backdrop').getAttribute('src')).toBe('/img/hero-seoul.webp')
  expect(plans.querySelector('h2').textContent).toContain('여행계획')
  expect(plans.querySelector('.journal-photo').getAttribute('src')).toBe('/img/jeonju.webp')
  expect(stories.querySelector('h2').textContent).toContain('여행정보 공유')
  expect(stories.querySelector('.backdrop').getAttribute('src')).toBe('/img/hero-hongjecheon.webp')
  document.querySelector('[aria-label="다음 여행지"]').click()
  await settle()
  expect(document.querySelector('.pick-photo').getAttribute('href')).toBe('/attractions.html?area=6')
  expect(document.querySelector('.pick-caption strong').textContent).toContain('부산')
  expect(document.querySelector('#recommend')).toBeNull()
  expect(document.querySelector('textarea')).toBeNull()
  document.querySelector('.scene-link[href="/board.html"]').click()
  await settle()
  expect(router.currentRoute.value.path).toBe('/board.html')
})
it('비로그인 글쓰기는 로그인 창을 연다', async () => {
  await setupBoard([])
  await click('글쓰기')
  const { useAuth } = await import('../src/stores/auth')
  expect(useAuth().modal.value).toBe('login')
})
