export function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback }
  catch { return fallback }
}

export function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true }
  catch { return false }
}

export function remove(key) {
  try { localStorage.removeItem(key) } catch { /* 저장 공간이 차단되어도 화면은 동작 */ }
}

export const today = () => new Date().toLocaleDateString('sv-SE')
export const assetUrl = path => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
