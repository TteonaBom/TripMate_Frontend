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
it('홈에서 추천 카드를 먼저 선택하고 글쓰기 폼 없이 게시판으로 연결한다', async () => {
it('홈에서 쓴 글을 같은 저장소로 보낸다', async () => {
  localStorage.setItem('session', JSON.stringify({ id: 'owner', name: '작성자' }))
  const { default: HomeView } = await import('../src/views/HomeView.vue')
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: HomeView },
    { path: '/attractions.html', name: 'attractions', component: { template: '<div />' } },
    { path: '/board.html', component: { template: '<div />' } },
  ] })
  await router.push('/'); await router.isReady()
  await mount(HomeView, { plugins: [router] })
  expect(Array.from(document.querySelectorAll('.section-title'), title => title.textContent))
    .toEqual(['떠나봄과 함께하는 특별한 여행', '떠나봄 추천 여행지'])
  document.querySelectorAll('.reco-slide')[1].click(); await settle()
  expect(router.currentRoute.value.path).toBe('/')
  expect(document.querySelectorAll('.reco-slide')[1].classList.contains('active')).toBe(true)
  expect(document.querySelector('form')).toBeNull()
  document.querySelector('.feature-card[href="/board.html"]').click()
  await settle()
  expect(router.currentRoute.value.path).toBe('/board.html')
  // 추천 여행지는 /recommend.html 페이지로 옮겨서 홈에는 없다.
  expect(document.querySelector('#recommend')).toBeNull()
  await input('#qTitle', '부산 여행')
  await input('#qPlace', '해운대')
  await input('#qContent', '즐거운 여행')
  await submit('.contact-form')
  expect(JSON.parse(localStorage.getItem('posts')).at(-1)).toMatchObject({ title: '부산 여행', content: '📍 해운대\n\n즐거운 여행', author: 'owner' })
})
it('비로그인 글쓰기는 로그인 창을 연다', async () => {
  await setupBoard([])
  await click('글쓰기')
  const { useAuth } = await import('../src/stores/auth')
  expect(useAuth().modal.value).toBe('login')
})
