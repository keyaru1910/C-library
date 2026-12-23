const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080/api/v1'

export interface ApiErrorBody {
  message?: string
}

/**
 * Gọi REST API của hệ thống thư viện và tự động gắn JWT token nếu có.
 */
export async function api<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = localStorage.getItem('token')
  const isForm = options.body instanceof FormData

  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  if (response.status === 401 || response.status === 403) {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    if (!path.includes('/auth/')) window.location.reload()
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody
    throw new Error(body.message || `Request failed (${response.status})`)
  }

  if (
    response.status === 204 ||
    response.headers.get('content-length') === '0'
  ) {
    return null as T
  }

  return (await response.json()) as T
}

/**
 * Tải tệp nhị phân (PDF/ảnh bìa) có xác thực và trả về Object URL.
 */
export async function authBlobUrl(path: string): Promise<string> {
  const token = localStorage.getItem('token')
  const response = await fetch(`${BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return URL.createObjectURL(await response.blob())
}
