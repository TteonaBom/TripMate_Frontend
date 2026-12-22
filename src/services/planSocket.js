import { apiUrl } from './api'

export function socketUrl() {
  const url = new URL(apiUrl('api/ws/plans'), location.origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.href
}

// 한 화면에서 하나의 계획만 구독한다. 재연결할 때 현재 참여 번호로 다시 인증한다.
export function connectPlans({ onOpen, onMessage, onClose }) {
  let socket, timer, closed = false, backoff = 1000
  function connect() {
    if (closed) return
    socket = new WebSocket(socketUrl())
    socket.onopen = () => {
      backoff = 1000
      onOpen?.()
    }
    socket.onmessage = event => {
      if (!closed) onMessage(JSON.parse(event.data))
    }
    socket.onclose = event => {
      if (closed) return
      onClose?.(event.code)
      if (!closed && event.code !== 1008) {
        timer = setTimeout(connect, backoff)
        backoff = Math.min(15000, backoff * 2)
      }
    }
  }
  connect()
  return {
    send(data) {
      if (closed || socket.readyState !== WebSocket.OPEN) return false
      socket.send(JSON.stringify(data))
      return true
    },
    close() {
      closed = true
      clearTimeout(timer)
      socket.close()
    },
  }
}
