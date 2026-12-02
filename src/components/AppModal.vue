<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({ open: Boolean, label: { type: String, required: true }, size: { type: String, default: '' }, modalClass: { type: String, default: '' } })
const emit = defineEmits(['close'])
const dialog = ref(null)
let previousFocus
let previousOverflow
let locked = false

function unlock() {
  if (!locked) return
  document.body.style.overflow = previousOverflow
  locked = false
  if (previousFocus?.isConnected) previousFocus.focus()
}

watch(() => props.open, async open => {
  if (!open) return unlock()
  previousFocus = document.activeElement
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  locked = true
  await nextTick()
  if (props.open) (dialog.value?.querySelector('[autofocus], input:not([disabled]), textarea, button') || dialog.value)?.focus()
})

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
