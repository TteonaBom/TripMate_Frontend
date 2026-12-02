import { createApp, h, nextTick } from 'vue'

const apps = []
export async function mount(component, { props = {}, plugins = [] } = {}) {
  const element = document.createElement('div')
  document.body.append(element)
  const app = createApp({ render: () => h(component, props) })
  for (const plugin of plugins) app.use(plugin)
  app.mount(element)
  apps.push({ app, element })
  await settle()
  return element
}
export function cleanup() {
  for (const { app, element } of apps.splice(0)) { app.unmount(); element.remove() }
  document.body.innerHTML = ''
  document.body.style.overflow = ''
}
export async function settle() { await new Promise(resolve => setTimeout(resolve, 0)); await nextTick() }
export async function input(selector, value, event = 'input') {
  const element = document.querySelector(selector)
  if (!element) throw new Error('입력 요소를 찾을 수 없습니다: ' + selector)
  element.value = value; element.dispatchEvent(new Event(event, { bubbles: true })); await settle()
}
export async function click(text, root = document) {
  const element = [...root.querySelectorAll('button')].find(button => button.textContent.trim() === text)
  if (!element) throw new Error('버튼을 찾을 수 없습니다: ' + text)
  element.click(); await settle()
}
export async function submit(selector) {
  document.querySelector(selector).dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await settle()
}
export const jsonResponse = (body, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
