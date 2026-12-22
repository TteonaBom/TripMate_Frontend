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
export function createMemo(parent, live) {
  let clientID = uniqueId(), pending, timer, composing = false, suspended = false
  const version = () => getSyncedVersion(view.state)
  const state = (memo, startVersion) => EditorState.create({
    doc: memo,
    extensions: [
      collab({ startVersion, clientID }), history(), keymap.of([...historyKeymap, ...defaultKeymap]),
      EditorView.lineWrapping, placeholder('교통편, 숙소 예약, 준비물 등을 적어 두세요.'),
      EditorView.contentAttributes.of({ 'aria-label': '공동 메모', role: 'textbox', 'aria-multiline': 'true' }),
      EditorView.domEventHandlers({
        compositionstart() { composing = true },
        compositionend() { composing = false; schedule() },
      }),
      EditorView.updateListener.of(update => {
        if (!update.docChanged) return
        live.memoLength = update.state.doc.length
        live.memoDirty = sendableUpdates(update.state).length > 0
        schedule()
      }),
    ],
  })
  const view = new EditorView({ state: state(live.savedMemo, live.versions.MEMO), parent })
  live.memoLength = view.state.doc.length

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(flush, 70)
  }
  function flush() {
    if (pending || composing || suspended || !live.ready) return
    const next = sendableUpdates(view.state)[0]
    live.memoDirty = !!next
    if (!next) return
    pending = { clientId: clientID, changeId: uniqueId(), baseVersion: version(), changes: encodeParts(next.changes) }
    if (!live.send('MEMO_EDIT', { data: pending })) pending = null
  }
  function recover(message) {
    if (sendableUpdates(view.state).length) live.unsavedMemo = view.state.doc.toString()
    pending = null
    suspended = false
    clientID = uniqueId()
    view.setState(state(live.savedMemo, live.versions.MEMO))
    live.memoDirty = false
    live.memoLength = view.state.doc.length
    live.warning = message
  }
  function apply(update) {
    if (update.version <= version()) return
    if (update.version !== version() + 1) return resync()
    view.dispatch(receiveUpdates(view.state, [incoming(update)]))
    if (pending?.changeId === update.changeId && clientID === update.clientId) pending = null
    live.memoDirty = !!sendableUpdates(view.state).length
    schedule()
  }
  function resync() {
    suspended = true
    live.send('MEMO_SYNC', { version: version() })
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
    destroy() {
      clearTimeout(timer)
      view.destroy()
    },
  }
}
