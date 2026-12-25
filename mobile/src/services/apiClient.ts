import AsyncStorage from '@react-native-async-storage/async-storage'

const TOKEN_STORAGE_KEY = 'clibrary_jwt_token'
const USER_STORAGE_KEY = 'clibrary_user_info'
const SERVER_URL_STORAGE_KEY = 'clibrary_server_url'

export const DEFAULT_SERVER_URL = 'http://192.168.1.10:8080/api/v1'

let unauthorizedHandler: (() => void) | null = null

export function registerUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler
}

/**
 * Chuẩn hóa URL backend người dùng nhập (tự thêm /api/v1 nếu thiếu).
 */
export function normalizeServerUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '')
  if (!trimmed) return DEFAULT_SERVER_URL
  if (trimmed.endsWith('/api/v1')) return trimmed
  return `${trimmed}/api/v1`
}

export async function getStoredServerUrl(): Promise<string> {
  const saved = await AsyncStorage.getItem(SERVER_URL_STORAGE_KEY)
  return saved || DEFAULT_SERVER_URL
}

export async function saveServerUrl(url: string): Promise<string> {
  const normalized = normalizeServerUrl(url)
  await AsyncStorage.setItem(SERVER_URL_STORAGE_KEY, normalized)
  return normalized
}

export async function getStoredToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_STORAGE_KEY)
}

export async function saveAuthSession(token: string, userJson: string) {
  await AsyncStorage.multiSet([
    [TOKEN_STORAGE_KEY, token],
    [USER_STORAGE_KEY, userJson],
  ])
}

export async function getStoredUserJson(): Promise<string | null> {
  return AsyncStorage.getItem(USER_STORAGE_KEY)
}

export async function clearAuthSession() {
  await AsyncStorage.multiRemove([TOKEN_STORAGE_KEY, USER_STORAGE_KEY])
}

/**
 * Gọi REST API của backend Spring Boot từ app điện thoại.
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const [baseUrl, token] = await Promise.all([
    getStoredServerUrl(),
    getStoredToken(),
  ])

  const isFormData = options.body instanceof FormData

  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })

  if (response.status === 401 || response.status === 403) {
    if (!path.includes('/auth/')) {
      await clearAuthSession()
      unauthorizedHandler?.()
    }
  }

  if (!response.ok) {
    const errorBody = (await response.json().catch(() => ({}))) as {
      message?: string
    }
    throw new Error(errorBody.message || `Lỗi máy chủ (${response.status})`)
  }

  if (
    response.status === 204 ||
    response.headers.get('content-length') === '0'
  ) {
    return null as T
  }

  return (await response.json()) as T
}
