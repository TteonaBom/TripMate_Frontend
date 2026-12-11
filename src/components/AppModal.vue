<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { lockModalScroll } from '../utils/modal'

const props = defineProps({ open: Boolean, label: { type: String, required: true }, size: { type: String, default: '' }, modalClass: { type: String, default: '' } })
const emit = defineEmits(['close'])
const dialog = ref(null)
let previousFocus
let releaseScroll

function unlock() {
  if (!releaseScroll) return
  const restoreFocus = releaseScroll()
  releaseScroll = null
  if (restoreFocus && previousFocus?.isConnected) previousFocus.focus()
}

watch(() => props.open, async open => {
  if (!open) return unlock()
  previousFocus = document.activeElement
  releaseScroll = lockModalScroll()
  await nextTick()
  if (props.open) (dialog.value?.querySelector('[autofocus]') || dialog.value?.querySelector('input:not([disabled]), textarea') || dialog.value?.querySelector('button') || dialog.value)?.focus()
}, { immediate: true })

function onKeydown(event) {
  if (event.key === 'Escape') { event.stopPropagation(); emit('close') }
  if (event.key !== 'Tab') return
  const targets = [...dialog.value.querySelectorAll('button, [href], input, select, textarea, [tabindex="0"]')]
    .filter(element => !element.disabled && element.getClientRects().length)
  if (!targets.length) { event.preventDefault(); dialog.value.focus(); return }
  const first = targets[0]
  const last = targets.at(-1)
  if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.value)) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}

onBeforeUnmount(unlock)
</script>

<template>
  <Teleport to="body">
    <template v-if="open">
      <div class="modal-backdrop show"></div>
      <div ref="dialog" class="modal show d-block" :class="modalClass" role="dialog" aria-modal="true" :aria-label="label" tabindex="-1" @click.self="emit('close')" @keydown="onKeydown">
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable" :class="size">
          <div class="modal-content"><slot /></div>
        </div>
      </div>
    </template>
  </Teleport>
</template>
