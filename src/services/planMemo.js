import { ChangeSet, EditorState } from '@codemirror/state'
import { collab, getSyncedVersion, receiveUpdates, sendableUpdates } from '@codemirror/collab'
import { history, historyKeymap, defaultKeymap } from '@codemirror/commands'
import { EditorView, keymap, placeholder } from '@codemirror/view'

export const uniqueId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')

export function encodeParts(changes) {
  const parts = []
  changes.iterChanges((from, to, _from, _to, insert) => parts.push({ from, to, insert: insert.toString() }), true)
  return parts
}

export function incoming(update) {
  return { changes: ChangeSet.of(update.changes, update.length), clientID: update.clientId }
}

// CodeMirror는 미확정 입력을 서버가 먼저 확정한 편집 위에 다시 적용한다.
export function createMemo(parent, live, note) {
  let clientID = uniqueId(), pending, timer, composing = false, suspended = false
  const label = note.id == null ? '공동 메모' : note.title + ' 공동 메모'
  const hint = note.id == null ? '교통편, 숙소 예약, 준비물 등을 적어 두세요.' : '만날 시간이나 예약 정보를 함께 적어 보세요.'
  const version = () => getSyncedVersion(view.state)
  const state = (memo, startVersion) => EditorState.create({
    doc: memo,
    extensions: [
      collab({ startVersion, clientID }), history(), keymap.of([...historyKeymap, ...defaultKeymap]),
      EditorView.lineWrapping, placeholder(hint),
      EditorView.contentAttributes.of({ 'aria-label': label, role: 'textbox', 'aria-multiline': 'true' }),
      EditorView.domEventHandlers({
        compositionstart() { composing = true },
        compositionend() { composing = false; schedule() },
      }),
      EditorView.updateListener.of(update => {
        if (!update.docChanged) return
        note.length = update.state.doc.length
        note.dirty = sendableUpdates(update.state).length > 0
        schedule()
      }),
    ],
  })
  const view = new EditorView({ state: state(note.saved, note.version), parent })
  note.length = view.state.doc.length

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(flush, 70)
  }
  function flush() {
    if (pending || composing || suspended || !live.ready) return
    const next = sendableUpdates(view.state)[0]
    note.dirty = !!next
    if (!next) return
    const changes = encodeParts(next.changes)
    // 같은 글을 동시에 지우면 병합 후 남은 변경이 없어도 CodeMirror에 저장 확인을 전달해야 한다.
    if (!changes.length) changes.push({ from: 0, to: 0, insert: '' })
    pending = { clientId: clientID, changeId: uniqueId(), baseVersion: version(), changes }
    if (!live.memos.send(note, 'MEMO_EDIT', { data: pending })) pending = null
  }
  function recover(message) {
    if (sendableUpdates(view.state).length) note.backup = view.state.doc.toString()
    pending = null
    suspended = false
    clientID = uniqueId()
    view.setState(state(note.saved, note.version))
    note.dirty = false
    note.length = view.state.doc.length
    live.warning = note.title ? note.title + ' 메모 — ' + message : message
  }
  function apply(update) {
    if (update.version <= version()) return
    if (update.version !== version() + 1) return resync()
    view.dispatch(receiveUpdates(view.state, [incoming(update)]))
    if (pending?.changeId === update.changeId && clientID === update.clientId) pending = null
    note.dirty = !!sendableUpdates(view.state).length
    schedule()
  }
  function resync() {
    suspended = true
    live.memos.send(note, 'MEMO_SYNC', { version: version() })
  }
  function sync(snapshot) {
    if (snapshot.version < version()) return
    for (const update of snapshot.updates) apply(update)
    if (snapshot.version !== version()) recover('메모가 변경되어 최신 내용을 불러왔어요.')
    pending = null
    suspended = false
    schedule()
  }
  return {
    apply, sync, resync, recover, flush,
    text: () => view.state.doc.toString(),
    focus: () => view.focus(),
    destroy() {
      clearTimeout(timer)
      view.destroy()
    },
  }
}
