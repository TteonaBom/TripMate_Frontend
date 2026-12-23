<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { createMemo } from '../../services/planMemo'

const props = defineProps({ live: { type: Object, required: true } })
const parent = ref()
const status = computed(() => !props.live.ready ? '연결 끊김, 저장 대기' : props.live.unsavedMemo ? '저장되지 않은 메모가 있어요.' : props.live.memoDirty ? '저장 중…' : '저장됨')
let editor
onMounted(() => {
  editor = createMemo(parent.value, props.live)
  props.live.mountEditor(editor)
})
onBeforeUnmount(() => {
  props.live.mountEditor(null)
  editor?.destroy()
})
</script>
<template>
  <section class="plan-panel" aria-labelledby="shared-memo-title">
    <div class="plan-toolbar">
      <h2 id="shared-memo-title"><i class="bi bi-pencil-square"></i> 공동 메모</h2>
      <small role="status">{{ status }}</small>
    </div>
    <div class="memo-help">
      <span>여행 멤버와 동시에 쓸 수 있어요. 쓰는 대로 저장돼요.</span>
      <small :class="live.memoLength > 1000 ? 'text-danger' : 'text-secondary'">{{ live.memoLength }} / 1,000자</small>
    </div>
    <div ref="parent" class="shared-memo"></div>
    <div v-if="live.unsavedMemo" class="mt-2" role="alert">
      <label for="memo-backup">저장되지 않은 내용이 있어요. 필요한 부분을 복사해 주세요.</label>
      <textarea id="memo-backup" readonly class="form-control mt-1" :value="live.unsavedMemo" @focus="$event.target.select()"></textarea>
      <button class="btn btn-sm btn-light mt-1" type="button" @click="live.unsavedMemo = ''">확인했어요</button>
    </div>
  </section>
</template>
<style scoped>
.memo-help { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.25rem 1rem; margin-bottom:.6rem; color:#586078; font-size:.9rem }
.shared-memo { border:1px solid #cbd8d5; border-radius:12px; overflow:hidden; background:white }
.shared-memo :deep(.cm-content) { min-height:96px; padding:12px; font-size:15px; line-height:1.65; font-family:inherit }
.shared-memo :deep(.cm-scroller) { max-height:300px; font-family:inherit }
.shared-memo :deep(.cm-focused) { outline:2px solid #289287; outline-offset:-2px; border-radius:12px }
</style>
