const base = import.meta.env.VITE_API_BASE_URL?.replace(/\/api\/?$/, '/') || import.meta.env.BASE_URL

/** 'api/...' 경로를 배포 경로(VITE_BASE_PATH) 또는 VITE_API_BASE_URL 아래의 주소로 바꾼다. */
export const apiUrl = path => `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`

export async function request(path, { method = 'GET', json, form, signal } = {}) {
  let response
  try {
    response = await fetch(apiUrl(path), {
      method,
      credentials: 'include',
      signal,
      ...(json === undefined ? { body: form } : {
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
    error.code = body?.code
    throw error
  }
  return body
}
