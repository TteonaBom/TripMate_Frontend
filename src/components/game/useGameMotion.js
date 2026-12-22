import { onBeforeUnmount } from 'vue'

/** 동작 줄이기가 켜져 있으면 마지막 프레임만 그린다. */
export function useGameMotion() {
  let frame
  let finish
  onBeforeUnmount(() => {
    if (frame != null) cancelAnimationFrame(frame)
    finish?.()
  })

  return (duration, update) => new Promise(resolve => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      update(1)
      resolve()
      return
    }
    finish = resolve
    const start = performance.now()
    function tick(now) {
      const t = Math.max(0, Math.min(1, (now - start) / duration))
      update(t)
      if (t < 1) frame = requestAnimationFrame(tick)
      else resolve()
    }
    frame = requestAnimationFrame(tick)
  })
}
