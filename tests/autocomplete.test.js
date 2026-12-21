import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { h, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { cleanup, input, jsonResponse, mount, settle } from './helpers'

vi.mock('../src/components/attractions/AttractionMap.vue', () => ({ default: { render: () => null } }))
vi.mock('../src/components/attractions/AttractionChart.vue', () => ({ default: { render: () => null } }))
vi.mock('../src/components/attractions/PlanMap.vue', () => ({ default: { render: () => null } }))
beforeEach(() => { vi.resetModules(); localStorage.clear(); HTMLElement.prototype.scrollIntoView = vi.fn() })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
const key = async (selector, name) => {
  document.querySelector(selector).dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
  await settle()
}
const options = () => [...document.querySelectorAll('[role="option"]')]
const listOpen = () => document.querySelector('[role="listbox"]')?.style.display !== 'none'

async function mountField(fetchSuggestions, delay = 20) {
  const { default: SearchAutocomplete } = await import('../src/components/SearchAutocomplete.vue')
  const value = ref('')
  const selected = []
  const submitted = vi.fn()
  await mount({
    render: () => h('form', { onSubmit: event => { event.preventDefault(); submitted() } }, [
      h(SearchAutocomplete, {
        id: 'field', modelValue: value.value, fetchSuggestions, delay,
        'onUpdate:modelValue': next => { value.value = next },
        onSelect: item => selected.push(item),
      }),
    ]),
  })
  return { value, selected, submitted }
}

it('입력이 멈춘 뒤에 한 번만 찾고, 겹치는 글자를 강조하며 키보드로 고른다', async () => {
  const fetchSuggestions = vi.fn(async word => [
    { key: 1, label: word + ' 해수욕장', sub: '부산 해운대구' },
    { key: 2, label: '더베이 ' + word },
  ])
  const { value, selected } = await mountField(fetchSuggestions)
  await input('#field', '해')
  await input('#field', '해운')
  await input('#field', '해운대')
  expect(fetchSuggestions).not.toHaveBeenCalled()
  await wait(40); await settle()

  expect(fetchSuggestions).toHaveBeenCalledTimes(1)
  expect(fetchSuggestions.mock.calls[0][0]).toBe('해운대')
  expect(listOpen()).toBe(true)
  expect(options().map(option => option.querySelector('mark').textContent)).toEqual(['해운대', '해운대'])
  expect(options()[0].textContent).toContain('부산 해운대구')

  await key('#field', 'ArrowDown'); await key('#field', 'ArrowDown')
  expect(options()[1].getAttribute('aria-selected')).toBe('true')
  expect(document.querySelector('#field').getAttribute('aria-activedescendant')).toBe(options()[1].id)
  await key('#field', 'Enter')
  expect(selected.map(item => item.key)).toEqual([2])
  expect(value.value).toBe('더베이 해운대')
  expect(listOpen()).toBe(false)
})

it('새로 입력하면 이전 요청을 취소해 늦게 온 결과가 목록을 덮지 않는다', async () => {
  const signals = []
  const fetchSuggestions = vi.fn((word, signal) => {
    signals.push(signal)
    return new Promise(resolve => setTimeout(() => resolve([{ key: word, label: word }]), word === '느린' ? 60 : 0))
  })
  await mountField(fetchSuggestions, 0)
  await input('#field', '느린'); await wait(5)
  await input('#field', '빠른'); await wait(80); await settle()

  expect(signals[0].aborted).toBe(true)
  expect(options().map(option => option.textContent.trim())).toEqual(['빠른'])
})

it('고른 항목 없이 Enter 를 누르면 원래 폼을 제출하고, 제출하면 대기 중인 추천을 취소한다', async () => {
  const fetchSuggestions = vi.fn(async word => [{ key: 1, label: word }])
  const { submitted, selected } = await mountField(fetchSuggestions, 30)
  await input('#field', '부산')
  document.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await wait(50); await settle()

  expect(submitted).toHaveBeenCalledTimes(1)
  expect(fetchSuggestions).not.toHaveBeenCalled()
  expect(listOpen()).toBe(false)
  expect(selected).toEqual([])
})

it('검색어를 지우면 목록을 닫고 서버를 부르지 않는다', async () => {
  const fetchSuggestions = vi.fn(async word => [{ key: 1, label: word }])
  await mountField(fetchSuggestions, 0)
  await input('#field', '부산'); await wait(5); await settle()
  expect(listOpen()).toBe(true)
  await input('#field', '   '); await wait(5); await settle()

  expect(fetchSuggestions).toHaveBeenCalledTimes(1)
  expect(listOpen()).toBe(false)
})

it('게시판은 저장된 글에서 검색 기준대로 추천하고, 고르면 바로 검색한다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({}, 200)))
  window.matchMedia = vi.fn(() => ({ matches: true }))
  localStorage.setItem('posts', JSON.stringify([
    { no: 1, title: '제주 맛집 정리', author: 'jeju', content: '', hits: 0, date: '2026-01-01' },
    { no: 2, title: '부산 여행 후기', author: 'busan', content: '', hits: 0, date: '2026-01-01' },
    { no: 3, title: '제주', author: 'jeju', content: '', hits: 0, date: '2026-01-01' },
    { no: 4, title: '봄 제주 여행', author: 'spring', content: '', hits: 0, date: '2026-01-01' },
  ]))
  const { default: BoardView } = await import('../src/views/BoardView.vue')
  await mount(BoardView)

  await input('[aria-label="검색어"]', '제주'); await wait(120); await settle()
  expect(options().map(option => option.textContent.trim())).toEqual(['제주', '제주 맛집 정리', '봄 제주 여행'])
  expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining('suggest'), expect.anything())

  options()[1].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); await settle()
  expect(document.querySelectorAll('tbody tr')).toHaveLength(1)
  expect(document.querySelector('.post-title').textContent).toBe('제주 맛집 정리')

  await input('[aria-label="검색 기준"]', 'author', 'change')
  await input('[aria-label="검색어"]', 'ju'); await wait(120); await settle()
  expect(options().map(option => option.textContent.trim())).toEqual(['jeju'])
})

it('관광지는 고른 지역·테마로 추천 API 를 부르고, 고르면 그 이름으로 검색한다', async () => {
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (url.endsWith('/sidos')) return jsonResponse([{ sidoCode: 6, sidoName: '부산' }])
    if (url.includes('/guguns')) return jsonResponse([{ gugunCode: 9, gugunName: '해운대구' }])
    if (url.includes('/stats')) return jsonResponse([])
    if (url.includes('/suggest')) return jsonResponse([{ no: 1001, title: '해운대 해수욕장', contentTypeId: 12, sidoName: '부산', gugunName: '해운대구' }])
    return jsonResponse({ items: [], total: 0 })
  }))
  const { default: AttractionsView } = await import('../src/views/AttractionsView.vue')
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/attractions.html', name: 'attractions', component: AttractionsView }] })
  await router.push('/attractions.html?area=6&sigungu=9&type=12'); await router.isReady()
  await mount(AttractionsView, { plugins: [router] })

  await input('#keyword', '해운'); await wait(300); await settle()
  const suggestUrl = fetch.mock.calls.map(([url]) => url).find(url => url.includes('/suggest'))
  const params = new URL(suggestUrl, 'http://localhost').searchParams
  expect(Object.fromEntries(params)).toEqual({ keyword: '해운', sido: '6', gugun: '9', type: '12' })
  expect(options()[0].textContent).toContain('부산 해운대구')

  options()[0].dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); await settle(); await settle()
  expect(router.currentRoute.value.query.q).toBe('해운대 해수욕장')
  expect(document.querySelector('#keyword').value).toBe('해운대 해수욕장')
})
