<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createMemo } from '../../services/planMemo'

const props = defineProps({ live: { type: Object, required: true }, note: { type: Object, required: true } })
const place = props.note.id != null
const id = place ? 'place-memo-' + props.note.id : 'shared-memo'
const expanded = ref(!place)
const parent = ref()
const status = computed(() => !props.live.ready ? '연결 끊김, 저장 대기' : props.note.backup ? '저장되지 않은 내용' : props.note.dirty ? '저장 중…' : '저장됨')
let editor, unmount

function mount() {
  if (editor) return
  editor = createMemo(parent.value, props.live, props.note)
  unmount = props.live.memos.mount(props.note, editor)
}
onMounted(() => { if (!place) mount() })
onBeforeUnmount(() => {
  unmount?.()
  editor?.destroy()
})
watch(() => props.note.backup, backup => { if (backup) expanded.value = true })
async function toggle() {
  expanded.value = !expanded.value
  // 접어도 아직 서버 승인을 받지 못한 입력과 한글 조합 상태를 유지한다.
  if (!expanded.value) { editor?.flush(); return }
  await nextTick()
  if (!parent.value) return
  mount()
  editor.focus()
  parent.value.scrollIntoView?.({ block: 'nearest' })
}
</script>

<template>
  <section :class="place ? 'place-memo' : 'plan-panel'" :aria-labelledby="id + '-title'">
    <button v-if="place" :id="id + '-title'" type="button" class="memo-toggle" :aria-expanded="expanded"
      :aria-label="note.title + (expanded ? ' 메모 접기' : note.saved ? ' 메모 열기' : ' 메모 추가')"
      :aria-controls="id" @click="toggle">
      <i class="bi bi-pencil-square" aria-hidden="true"></i>
      <span>{{ expanded ? '메모 접기' : note.saved ? '메모' : '메모 추가' }}</span>
      <span v-if="!expanded && note.saved" class="memo-preview">{{ note.saved }}</span>
      <small v-if="expanded || note.dirty || note.backup" role="status">{{ status }}</small>
      <i v-if="expanded || note.saved" class="bi" :class="expanded ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true"></i>
    </button>
    <div v-else class="plan-toolbar">
      <h2 :id="id + '-title'"><i class="bi bi-pencil-square"></i> 공동 메모</h2>
      <small role="status">{{ status }}</small>
    </div>
    <div v-show="expanded" :id="id" class="memo-body">
      <div class="memo-help">
        <span v-if="!place">여행 멤버와 동시에 쓸 수 있어요. 쓰는 대로 저장돼요.</span>
        <span v-else>함께 쓰는 메모</span>
        <small :class="note.length > 1000 ? 'text-danger' : 'text-secondary'">{{ note.length }} / 1,000자</small>
      </div>
      <div ref="parent" class="shared-memo"></div>
      <div v-if="note.backup" class="mt-2" role="alert">
        <label :for="id + '-backup'">저장되지 않은 내용이 있어요. 필요한 부분을 복사해 주세요.</label>
        <textarea :id="id + '-backup'" readonly class="form-control mt-1" :value="note.backup" @focus="$event.target.select()"></textarea>
        <button class="btn btn-sm btn-light mt-1" type="button" @click="note.backup = ''">확인했어요</button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.memo-help { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.25rem 1rem; margin-bottom:.6rem; color:#586078; font-size:.9rem }
.shared-memo { border:1px solid #cbd8d5; border-radius:12px; overflow:hidden; background:white }
.shared-memo :deep(.cm-content) { min-height:96px; padding:12px; font-size:15px; line-height:1.65; font-family:inherit }
.shared-memo :deep(.cm-scroller) { max-height:300px; font-family:inherit }
.shared-memo :deep(.cm-focused) { outline:2px solid #289287; outline-offset:-2px; border-radius:12px }
.place-memo { margin: .25rem 0 0 calc(34px + .85rem); }
.memo-toggle { display:flex; align-items:center; gap:.4rem; width:100%; min-height:30px; padding:0; border:0; background:none; color:var(--trip-dark); font-size:.82rem; font-weight:700; text-align:left; }
.memo-toggle:hover { color:var(--trip) }
.memo-toggle:focus-visible { outline:2px solid var(--trip); outline-offset:2px; border-radius:.25rem }
.memo-preview { flex:1; min-width:0; color:#525c76; font-weight:500; white-space:nowrap; text-overflow:ellipsis; overflow:hidden }
.memo-toggle small { margin-left:auto; color:#586078; font-weight:500; font-size:.78rem }
.place-memo .memo-body { display:flex; flex-direction:column; gap:.35rem; padding-top:.25rem }
.place-memo .memo-help { order:1; margin:0; font-size:.76rem }
.place-memo .shared-memo { border-color:#d7dbec; border-radius:.6rem }
.place-memo :deep(.cm-focused) { outline-color:var(--trip); border-radius:.6rem }
.place-memo :deep(.cm-content) { min-height:72px; padding:8px 10px; font-size:.9rem }
.place-memo :deep(.cm-scroller) { max-height:160px }
@media(max-width:575px) {
  .place-memo { margin-left:0 }
  .memo-toggle { min-height:36px }
  .place-memo :deep(.cm-content) { font-size:1rem }
}
</style>
