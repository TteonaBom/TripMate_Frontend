import { reactive } from 'vue'
import { Text } from '@codemirror/state'
import { incoming } from '../services/planMemo'

function documentState({ id = null, memo = '', version = 0 } = {}, title = '') {
  return { id, title, version, saved: memo, length: memo.length, dirty: false, backup: '' }
}

// 하나의 WebSocket에서 전체 메모와 각 장소의 변경 이력, 승인 대기, 복구 상태를 분리한다.
export function usePlanMemos(send, onMainChange) {
  const editors = new Map()
  const memos = reactive({
    main: documentState(), places: {}, removed: [],
    get pending() { return this.main.dirty || Object.values(this.places).some(note => note.dirty) },
    get hasBackup() { return !!this.main.backup || this.removed.length > 0 || Object.values(this.places).some(note => note.backup) },
    mount(note, editor) {
      editors.set(note.id, editor)
      return () => { if (editors.get(note.id) === editor) editors.delete(note.id) }
    },
    send(note, type, payload) {
      return note.id == null ? send(type, payload) : send('PLACE_' + type, { ...payload, placeMemoId: note.id })
    },
    flush() { for (const editor of editors.values()) editor.flush() },
    resync(placesOnly = false) {
      for (const [id, editor] of editors) if (!placesOnly || id != null) editor.resync()
    },
    reset(state) {
      editors.clear()
      this.main = documentState({ memo: state?.memo || '', version: state?.versions?.MEMO })
      this.places = {}
      this.removed = []
      this.reconcile(state?.items || [])
    },
    reconcile(items) {
      const keep = new Set()
      for (const item of items) {
        const snapshot = item.placeMemo
        if (!snapshot) continue
        const id = snapshot.id
        keep.add(id)
        const note = this.places[id]
        if (!note) this.places[id] = documentState(snapshot, item.title)
        else if (snapshot.version > note.version) {
          // 열린 편집기는 서버 이력을 받아 미확정 입력 위에 병합한다.
          const editor = editors.get(id)
          if (editor) editor.resync()
          else Object.assign(note, documentState(snapshot, item.title))
        }
      }
      for (const note of Object.values(this.places)) {
        if (keep.has(note.id)) continue
        // 다른 멤버가 장소를 뺀 순간의 미확정 원문은 계획 화면에서 복사할 수 있다.
        const text = note.dirty ? editors.get(note.id)?.text() : note.backup
        if (text) this.removed.push({ id: note.id, title: note.title, text })
        editors.delete(note.id)
        delete this.places[note.id]
      }
    },
    receive(type, data) {
      const id = data.placeMemoId ?? null
      const note = id == null ? this.main : this.places[id]
      if (!note) return
      const editor = editors.get(id)
      if (type === 'ERROR') {
        if (data.code === 'MEMO_RESYNC') editor?.resync()
        else editor?.recover(data.message)
        return
      }
      if (type.endsWith('_APPLIED')) {
        if (data.version <= note.version) return
        if (data.version !== note.version + 1 || data.length !== note.saved.length) {
          if (editor) editor.resync()
          else this.send(note, 'MEMO_SYNC', { version: note.version })
          return
        }
        note.saved = incoming(data).changes.apply(Text.of(note.saved.split('\n'))).toString()
        note.version = data.version
        editor?.apply(data)
      } else {
        if (data.version < note.version) return editor?.resync()
        note.saved = data.memo
        note.version = data.version
        editor?.sync(data)
      }
      if (!editor) note.length = note.saved.length
      if (id == null) onMainChange(note)
    },
  })
  return memos
}
