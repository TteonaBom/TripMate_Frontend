let openModals = 0
let previousOverflow = ''

export function lockModalScroll() {
  if (openModals === 0) previousOverflow = document.body.style.overflow
  openModals++
  document.body.style.overflow = 'hidden'
  let released = false
  return () => {
    if (!released) { released = true; openModals-- }
    if (openModals === 0) document.body.style.overflow = previousOverflow
    return openModals === 0
  }
}
