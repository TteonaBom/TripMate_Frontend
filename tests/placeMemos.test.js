import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { EditorView } from '@codemirror/view'
import { usePlanMemos } from '../src/composables/usePlanMemos'
import SharedMemo from '../src/components/plans/SharedMemo.vue'
import { cleanup, mount, settle } from './helpers'

const beach = { title: '해운대', placeMemo: { id: 41, memo: '오후', version: 2 } }
const food = { title: '식당', placeMemo: { id: 42, memo: '', version: 0 } }
const insert = (placeMemoId, version, length, text) => ({
  placeMemoId, version, length, changes: [{ from: length, to: length, insert: text }], clientId: 'friend', changeId: 'a',
})
let memos, live, send
beforeEach(() => {
  send = vi.fn(() => true)
  memos = usePlanMemos(send, vi.fn())
  memos.reset({ memo: 'KTX', items: [beach, food] })
  live = reactive({ memos, ready: true })
})
afterEach(cleanup)

it('열지 않은 장소의 실시간 미리보기와 방문 순서가 바뀐 후에도 각 메모를 구분한다', async () => {
  const root = await mount(SharedMemo, { props: { live, note: memos.places[41] } })
  const first = insert(41, 3, 2, ' 5시')
  memos.receive('PLACE_MEMO_APPLIED', first)
  memos.receive('PLACE_MEMO_APPLIED', first)
  memos.receive('PLACE_MEMO_APPLIED', insert(42, 1, 0, '예약'))
  memos.reconcile([food, beach])
  await settle()
  expect(root.querySelector('.cm-content')).toBeNull()
  expect(root.querySelector('.memo-preview').textContent).toBe('오후 5시')
  expect(memos.places[42].saved).toBe('예약')
  expect(memos.main.saved).toBe('KTX')
  memos.receive('PLACE_MEMO_APPLIED', insert(41, 5, 5, '일몰'))
  expect(send).toHaveBeenCalledWith('PLACE_MEMO_SYNC', { placeMemoId: 41, version: 3 })
  memos.receive('PLACE_MEMO_SYNC', { placeMemoId: 41, version: 5, memo: '일몰', updates: [] })
  await settle()
  expect(root.querySelector('.memo-preview').textContent).toBe('일몰')
})

async function open(note) {
  const root = await mount(SharedMemo, { props: { live, note } })
  const toggle = root.querySelector('.memo-toggle')
  toggle.click()
  await settle()
  const editor = EditorView.findFromDOM(root.querySelector('.cm-content'))
  return { root, toggle, editor }
}

it('접은 장소도 저장 확인을 기다리며 재접속 때 해당 장소의 변경만 병합한다', async () => {
  const { toggle, editor, root } = await open(memos.places[41])
  editor.dispatch({ changes: { from: 0, insert: '첫날 ' } })
  toggle.click()
  expect(memos.pending).toBe(true)
  expect(send).toHaveBeenCalledWith('PLACE_MEMO_EDIT', { placeMemoId: 41, data: expect.objectContaining({ baseVersion: 2 }) })
  memos.resync(true)
  expect(send).toHaveBeenLastCalledWith('PLACE_MEMO_SYNC', { placeMemoId: 41, version: 2 })
  const remote = insert(41, 3, 2, ' 5시')
  memos.receive('PLACE_MEMO_SYNC', { placeMemoId: 41, version: 3, memo: '오후 5시', updates: [remote] })
  memos.flush()
  const [type, { placeMemoId, data }] = send.mock.calls.at(-1)
  expect([type, placeMemoId, data.baseVersion]).toEqual(['PLACE_MEMO_EDIT', 41, 3])
  memos.receive('PLACE_MEMO_APPLIED', { ...data, placeMemoId, version: 4, length: 5 })
  await settle()
  expect(memos.pending).toBe(false)
  expect(root.querySelector('.memo-preview').textContent).toBe('첫날 오후 5시')
  expect(memos.places[42].saved).toBe('')
  expect(memos.main.saved).toBe('KTX')
})

it('다른 멤버가 장소를 뺀 경우 미저장 원문을 복구하고 새로 담은 장소와 분리한다', async () => {
  live.ready = false
  const { editor } = await open(memos.places[42])
  editor.dispatch({ changes: { from: 0, insert: '저녁 7시 예약' } })
  expect(memos.pending).toBe(true)
  memos.reconcile([beach, { ...food, placeMemo: { ...food.placeMemo, id: 43 } }])
  expect(memos.removed).toEqual([{ id: 42, title: '식당', text: '저녁 7시 예약' }])
  expect(memos.hasBackup).toBe(true)
  expect(memos.pending).toBe(false)
  expect(memos.places[43].saved).toBe('')
  memos.flush()
  expect(send).not.toHaveBeenCalled()
})

it('같은 글자를 동시에 지워서 변경이 남지 않아도 다음 입력을 계속 저장한다', async () => {
  const { editor } = await open(memos.places[41])
  const changes = [{ from: 0, to: 2, insert: '' }]
  editor.dispatch({ changes })
  memos.receive('PLACE_MEMO_APPLIED', { ...insert(41, 3, 2, ''), changes })
  editor.dispatch({ changes: { from: 0, insert: '아침' } })
  for (const version of [4, 5]) {
    memos.flush()
    const [, { data }] = send.mock.calls.at(-1)
    expect(data.changes.length).toBeGreaterThan(0)
    memos.receive('PLACE_MEMO_APPLIED', { ...data, placeMemoId: 41, version, length: 0 })
  }
  expect(memos.pending).toBe(false)
  expect(memos.places[41].saved).toBe('아침')
})
