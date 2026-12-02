const base = import.meta.env.VITE_API_BASE_URL || import.meta.env.BASE_URL

export async function request(path, { method = 'GET', json, signal } = {}) {
  let response
  try {
    response = await fetch(`${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`, {
      method,
      credentials: 'include',
      signal,
      ...(json === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(json),
      }),
    })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('서버에 연결할 수 없습니다. 백엔드가 실행 중인지 확인해 주세요.')
  }
  const body = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const error = new Error(body?.message || `요청에 실패했습니다. (${response.status})`)
    error.status = response.status
    throw error
  }
  return body
}
