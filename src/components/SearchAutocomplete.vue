<script setup>
/**
 * 검색창 자동완성 (관광지·게시판 공용)
 *
 * fetchSuggestions(word, signal) 이 [{ key, label, sub? }] 를 돌려주면 입력창 아래에 목록을 띄운다.
 * - 입력이 delay(ms) 동안 멈췄을 때만 찾는다. (키마다 서버를 부르지 않도록)
 * - 새로 입력하면 진행 중인 요청을 취소해 늦게 온 이전 결과가 목록을 덮지 않는다.
 * - v-model 은 한글을 "조합하는 중"에는 값을 갱신하지 않으므로 :value + @input 으로 바로 받는다.
 * - ↑↓ 로 고르고 Enter 로 선택, Esc 로 닫는다. 고른 항목 없이 Enter 를 누르면 원래 폼이 제출된다.
 * - 입력창이 들어 있는 form 이 제출되면 목록을 닫고 대기 중인 요청도 취소한다.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  modelValue: { type: String, default: '' },
  fetchSuggestions: { type: Function, required: true },
  delay: { type: Number, default: 250 },
})
const emit = defineEmits(['update:modelValue', 'select'])

const uid = 'ac-' + Math.random().toString(36).slice(2, 8)
const input = ref(null)
const items = ref([])
const open = ref(false)
const active = ref(-1)
const word = ref('') // 목록을 만든 검색어 (강조 표시용)
let timer = null
let controller = null
let form = null

const activeId = computed(() => (open.value && active.value >= 0 ? uid + '-' + active.value : undefined))

function cancel() {
  clearTimeout(timer)
  timer = null
  controller?.abort()
  controller = null
}
function close() {
  cancel()
  open.value = false
  active.value = -1
}

function onInput(event) {
  const value = event.target.value
  emit('update:modelValue', value)
  cancel()
  const keyword = value.trim()
  if (!keyword) { items.value = []; close(); return }
  timer = setTimeout(async () => {
    const current = new AbortController()
    controller = current
    try {
      const result = await props.fetchSuggestions(keyword, current.signal)
      if (current.signal.aborted) return
      items.value = Array.isArray(result) ? result : []
      word.value = keyword
      active.value = -1
      open.value = items.value.length > 0
    } catch (error) {
      if (error?.name !== 'AbortError' && !current.signal.aborted) { items.value = []; open.value = false }
    } finally {
      if (controller === current) controller = null
    }
  }, props.delay)
}

function choose(item) {
  close()
  emit('update:modelValue', item.label)
  emit('select', item)
}

function onKeydown(event) {
  if (event.isComposing || event.keyCode === 229) return // 한글 조합 중 Enter·방향키는 IME 가 처리
  const count = items.value.length
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    if (!open.value) { if (count) open.value = true; return }
    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    active.value = (active.value + step + count) % count
  } else if (event.key === 'Enter') {
    if (open.value && active.value >= 0) { event.preventDefault(); choose(items.value[active.value]) }
    else close() // 고른 항목이 없으면 그대로 폼 제출
  } else if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    close()
  }
}

/** 검색어와 겹치는 부분을 나눈다. v-html 없이 텍스트로만 출력해 안전하다. */
function parts(label) {
  const text = String(label)
  const index = word.value ? text.toLowerCase().indexOf(word.value.toLowerCase()) : -1
  if (index < 0) return [text, '', '']
  return [text.slice(0, index), text.slice(index, index + word.value.length), text.slice(index + word.value.length)]
}

onMounted(() => {
  form = input.value?.form ?? null
  form?.addEventListener('submit', close)
})
onBeforeUnmount(() => {
  form?.removeEventListener('submit', close)
  cancel()
})
defineExpose({ focus: () => input.value?.focus(), close })
</script>

<template>
  <div class="autocomplete">
    <input
      v-bind="$attrs" ref="input" :value="modelValue" class="form-control" autocomplete="off"
      role="combobox" aria-autocomplete="list" :aria-expanded="open" :aria-controls="uid"
      :aria-activedescendant="activeId"
      @input="onInput" @keydown="onKeydown" @blur="open = false"
      @focus="items.length && modelValue.trim() === word && (open = true)">
    <ul v-show="open" :id="uid" class="autocomplete-list" role="listbox">
      <li
        v-for="(item, index) in items" :id="uid + '-' + index" :key="item.key" role="option"
        class="autocomplete-item" :class="{ active: index === active }" :aria-selected="index === active"
        @mousedown.prevent="choose(item)" @mousemove="active = index">
        <span class="autocomplete-label">{{ parts(item.label)[0] }}<mark>{{ parts(item.label)[1] }}</mark>{{ parts(item.label)[2] }}</span>
        <span v-if="item.sub" class="autocomplete-sub">{{ item.sub }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.autocomplete { position: relative; flex: 1; min-width: 0; }
.autocomplete-list {
  position: absolute; z-index: 1050; top: calc(100% + 4px); left: 0; right: 0;
  max-height: 22rem; margin: 0; padding: .35rem 0; overflow-y: auto; list-style: none;
  background: #fff; border: 1px solid #e3e6ef; border-radius: .6rem; box-shadow: 0 10px 24px rgb(30 40 90 / .12);
}
.autocomplete-item { display: flex; align-items: baseline; gap: .5rem; padding: .55rem .9rem; cursor: pointer; }
.autocomplete-item.active { background: #eef0fd; }
.autocomplete-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.autocomplete-label mark { padding: 0; background: none; color: #5b6ee8; font-weight: 700; }
.autocomplete-sub { flex: 0 0 auto; color: #9aa0b1; font-size: .82rem; }
</style>
