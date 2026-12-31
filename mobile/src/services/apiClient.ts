import AsyncStorage from '@react-native-async-storage/async-storage'
import { NativeModules } from 'react-native'

const TOKEN_STORAGE_KEY = 'clibrary_jwt_token'
const USER_STORAGE_KEY = 'clibrary_user_info'
const SERVER_URL_STORAGE_KEY = 'clibrary_server_url'
const LEGACY_PLACEHOLDER_URL = 'http://192.168.1.10:8080/api/v1'
const PRODUCTION_SERVER_URL = 'https://clibrary.io.vn/api/v1'

/**
 * Xác định URL backend mặc định: ưu tiên biến môi trường EXPO_PUBLIC_API_URL,
 * nếu đang chạy dev trên Metro LAN thì lấy IP máy tính, còn bản build APK/production trỏ về VPS.
 */
export function detectDefaultServerUrl(): string {
  const envApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim()
  if (envApiUrl) {
    return envApiUrl.replace(/\/+$/, '')
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    try {
      const scriptUrl = (
        NativeModules as { SourceCode?: { scriptURL?: string } }
      )?.SourceCode?.scriptURL
      if (scriptUrl) {
        const match = scriptUrl.match(/^https?:\/\/([^:/]+)(?::\d+)?/)
        const host = match?.[1]
        if (host && host !== 'localhost' && host !== '127.0.0.1') {
          return `http://${host}:8080/api/v1`
        }
      }
    } catch {
      // Bỏ qua và dùng URL dự phòng
    }
    return 'http://192.168.2.11:8080/api/v1'
  }

  return PRODUCTION_SERVER_URL
}

export const DEFAULT_SERVER_URL = detectDefaultServerUrl()

let unauthorizedHandler: (() => void) | null = null

export function registerUnauthorizedHandler(handler: () => void) {
  unauthorizedHandler = handler
}

/**
 * Chuẩn hóa URL backend người dùng nhập (tự thêm /api/v1 nếu thiếu).
 */
export function normalizeServerUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '')
  if (!trimmed) return detectDefaultServerUrl()
  if (trimmed.endsWith('/api/v1')) return trimmed
  return `${trimmed}/api/v1`
}

export async function getStoredServerUrl(): Promise<string> {
  const saved = await AsyncStorage.getItem(SERVER_URL_STORAGE_KEY)
  if (!saved || saved === LEGACY_PLACEHOLDER_URL) {
    return detectDefaultServerUrl()
  }
  return saved
}

/**
 * Kiểm tra nhanh xem điện thoại có gọi được tới Backend (/system/health) không.
 */
export async function testServerConnection(rawUrl: string): Promise<string> {
  const normalized = normalizeServerUrl(rawUrl)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)

  try {
    const res = await fetch(`${normalized}/system/health`, {
      signal: controller.signal,
    })
    if (!res.ok) {
      throw new Error(`Máy chủ phản hồi mã lỗi ${res.status}`)
    }
    return normalized
  } finally {
    clearTimeout(timer)
  }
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

export interface MultipartFilePart {
  fieldName: string
  uri: string
  fileName: string
  mimeType: string
}

/**
 * Upload ảnh bìa sách dạng multipart/form-data bằng XMLHttpRequest gốc của React Native
 * để tránh lỗi "Unsupported FormDataPart implementation" của fetch trên Expo SDK mới.
 */
export async function uploadMultipartFiles<T = unknown>(
  path: string,
  files: MultipartFilePart[]
): Promise<T> {
  const [baseUrl, token] = await Promise.all([
    getStoredServerUrl(),
    getStoredToken(),
  ])

  const formData = new FormData()
  for (const file of files) {
    formData.append(file.fieldName, {
      uri: file.uri,
      name: file.fileName,
      type: file.mimeType,
    } as unknown as Blob)
  }

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${baseUrl}${path}`)
    xhr.timeout = 90000

    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    }

    xhr.onload = () => {
      if (xhr.status === 401 || xhr.status === 403) {
        void clearAuthSession().then(() => {
          unauthorizedHandler?.()
        })
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        if (!xhr.responseText) {
          resolve(null as T)
          return
        }
        try {
          resolve(JSON.parse(xhr.responseText) as T)
        } catch {
          reject(new Error('Phản hồi từ máy chủ không đúng định dạng JSON.'))
        }
        return
      }

      try {
        const errBody = JSON.parse(xhr.responseText) as { message?: string }
        reject(
          new Error(errBody.message || `Lỗi máy chủ (${xhr.status})`)
        )
      } catch {
        reject(new Error(`Lỗi máy chủ (${xhr.status})`))
      }
    }

    xhr.onerror = () => {
      reject(new Error('Không thể gửi ảnh tới máy chủ. Kiểm tra lại kết nối mạng.'))
    }

    xhr.ontimeout = () => {
      reject(new Error('Quá thời gian chờ AI phân tích ảnh. Vui lòng thử lại.'))
    }

    xhr.send(formData)
  })
}
