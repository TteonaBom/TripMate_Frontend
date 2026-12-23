import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, click, input, jsonResponse, mount, settle, submit } from './helpers'

const row = { no: 2, title: '제주 일주', author: '바다', date: '2026-12-10', hits: 1, photoCount: 2 }
const post = { ...row, mine: true, content: '돌담길', version: 3, photos: [15, 16] }
const image = (name = '사진.jpg') => new File(['photo'], name, { type: 'image/jpeg' })
let createURL, revokeURL

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
  localStorage.setItem('session', JSON.stringify({ id: 'owner', name: '바다' }))
  let no = 0
  createURL = vi.fn(() => 'blob:preview-' + ++no)
  revokeURL = vi.fn()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = createURL
    static revokeObjectURL = revokeURL
  })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
async function setup() {
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    if (url === '/api/posts') return jsonResponse([row])
    if (url === '/api/posts/2') return jsonResponse(post)
    if (options.method === 'DELETE') return jsonResponse(null, 204)
    return jsonResponse(post)
  }))
  const { default: BoardView } = await import('../src/views/BoardView.vue')
  await mount(BoardView)
}
async function choose(...files) {
  const picker = document.querySelector('[type="file"]')
  Object.defineProperty(picker, 'files', { value: files, configurable: true })
  picker.dispatchEvent(new Event('change'))
  await settle()
}
async function openPost() {
  document.querySelector('tbody tr').click()
  await settle()
}

it('프로필 이름으로 검색하고 동명이인의 글에서는 수정과 삭제 버튼을 숨긴다', async () => {
  await setup()
  expect(document.querySelector('.author-chip').textContent).toBe('바다')
  await input('[aria-label="검색 기준"]', 'author', 'change')
  await input('[aria-label="검색어"]', '바다')
  await submit('.board-search')
  expect(document.querySelector('.post-title').textContent).toContain('제주 일주')
  fetch.mockResolvedValueOnce(jsonResponse({ ...post, mine: false }))
  await openPost()
  expect(document.querySelector('.post-meta span').textContent).toBe('바다')
  expect(document.querySelector('[role="dialog"]').textContent).not.toMatch(/글수정|글삭제/)
})

it('사진 다섯 장을 미리 보고 저장할 때만 multipart로 보낸다', async () => {
  await setup()
  await click('글쓰기')
  await input('#postSubject', '제주 일주')
  await input('#postContent', '돌담길')
  await choose(...Array.from({ length: 6 }, () => image()))
  expect(document.querySelector('[role=alert]').textContent).toContain('5장')
  expect(createURL).not.toHaveBeenCalled()
  await choose(...Array.from({ length: 5 }, () => image()))
  expect(document.querySelectorAll('.photo-preview')).toHaveLength(5)
  expect(document.querySelector('.photo-add').disabled).toBe(true)
  expect(fetch).toHaveBeenCalledTimes(1)
  await submit('.post-form')
  const [url, options] = fetch.mock.calls[1]
  expect(url).toBe('/api/members/me/posts')
  expect(options.method).toBe('POST')
  expect(options.headers).toBeUndefined()
  expect(options.body.getAll('photos')).toHaveLength(5)
  expect(options.body.get('author')).toBeNull()
  expect(options.body.get('content')).toBe('돌담길')
  expect(revokeURL).toHaveBeenCalledTimes(5)
  expect(localStorage.getItem('posts')).toBeNull()
})

it('상세 사진을 전환하고 기존 사진을 포함해 다섯 장까지만 수정한다', async () => {
  await setup()
  expect(document.querySelector('.post-photos').textContent).toContain('2')
  await openPost()
  document.querySelector('[aria-label="사진 2 보기"]').click(); await settle()
  expect(document.querySelector('.review-gallery a img').getAttribute('src')).toBe('/api/posts/2/photos/16')
  await click('글수정')
  await choose(image(), image(), image(), image())
  expect(document.querySelectorAll('.photo-preview')).toHaveLength(2)
  document.querySelector('[aria-label="사진 1 삭제"]').click(); await settle()
  await choose(image('추가.jpg'))
  await submit('.post-form')
  const [url, options] = fetch.mock.calls.find(([, options]) => options.method === 'PUT')
  expect(url).toBe('/api/members/me/posts/2')
  expect(options.body.getAll('keep')).toEqual(['16'])
  expect(options.body.get('version')).toBe('3')
  expect(options.body.get('photos').name).toBe('추가.jpg')
  expect(revokeURL).toHaveBeenCalledTimes(1)
})

it('사진 형식과 용량을 검사하고 실패 후 재시도하거나 취소할 수 있다', async () => {
  await setup()
  await openPost()
  await click('글수정')
  await choose(new File(['text'], 'memo.txt', { type: 'text/plain' }))
  expect(document.querySelector('[role=alert]').textContent).toContain('JPG')
  const big = image()
  Object.defineProperty(big, 'size', { value: 10 * 1024 * 1024 + 1 })
  await choose(big)
  expect(document.querySelector('[role=alert]').textContent).toContain('10MB')
  await choose(image())
  fetch.mockResolvedValueOnce(jsonResponse({ message: '사진 저장 실패' }, 503))
  await submit('.post-form')
  expect(document.querySelector('[role=alert]').textContent).toContain('사진 저장 실패')
  expect(document.querySelectorAll('.photo-preview')).toHaveLength(3)
  await click('취소')
  expect(revokeURL).toHaveBeenCalledTimes(1)
  expect(document.querySelector('[role=dialog]')).toBeNull()
})

it('기존 기기 글을 자동으로 공개하지 않고 서버 글과 같은 번호여도 구분한다', async () => {
  localStorage.setItem('posts', JSON.stringify([{ ...row, author: 'owner', title: '로컬', content: '보관' }]))
  await setup()
  expect(document.querySelectorAll('tbody tr')).toHaveLength(2)
  expect(fetch).toHaveBeenCalledTimes(1)
  await openPost()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  await click('글삭제')
  expect(fetch).toHaveBeenCalledWith('/api/members/me/posts/2?version=3', expect.objectContaining({ method: 'DELETE' }))
  expect(JSON.parse(localStorage.getItem('posts'))[0].title).toBe('로컬')
})
