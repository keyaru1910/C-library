import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import {
  apiRequest,
  clearAuthSession,
  DEFAULT_SERVER_URL,
  getStoredServerUrl,
  getStoredToken,
  getStoredUserJson,
  registerUnauthorizedHandler,
  saveAuthSession,
  saveServerUrl,
} from '../services/apiClient'
import type { AuthUser, UserRole } from '../types/library'

interface AuthContextValue {
  user: AuthUser | null
  serverUrl: string
  initializing: boolean
  isStaff: boolean
  updateServerUrl: (url: string) => Promise<string>
  login: (username: string, password: string) => Promise<void>
  register: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [serverUrl, setServerUrl] = useState<string>(DEFAULT_SERVER_URL)
  const [initializing, setInitializing] = useState(true)

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setUser(null)
    })

    const hydrateSession = async () => {
      try {
        const [savedUrl, token, userJson] = await Promise.all([
          getStoredServerUrl(),
          getStoredToken(),
          getStoredUserJson(),
        ])
        setServerUrl(savedUrl)
        if (token && userJson) {
          setUser(JSON.parse(userJson) as AuthUser)
        }
      } catch {
        await clearAuthSession()
      } finally {
        setInitializing(false)
      }
    }

    void hydrateSession()
  }, [])

  const updateServerUrl = async (url: string) => {
    const normalized = await saveServerUrl(url)
    setServerUrl(normalized)
    return normalized
  }

  const login = async (username: string, password: string) => {
    const data = await apiRequest<{
      token: string
      username: string
      role: UserRole
    }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: username.trim(), password }),
    })

    const nextUser: AuthUser = { username: data.username, role: data.role }
    await saveAuthSession(data.token, JSON.stringify(nextUser))
    setUser(nextUser)
  }

  const register = async (username: string, password: string) => {
    const data = await apiRequest<{
      token: string
      username: string
      role: UserRole
    }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username: username.trim(), password }),
    })

    const nextUser: AuthUser = { username: data.username, role: data.role }
    await saveAuthSession(data.token, JSON.stringify(nextUser))
    setUser(nextUser)
  }

  const logout = async () => {
    await clearAuthSession()
    setUser(null)
  }

  const isStaff = user?.role === 'ADMIN' || user?.role === 'LIBRARIAN'

  return (
    <AuthContext.Provider
      value={{
        user,
        serverUrl,
        initializing,
        isStaff,
        updateServerUrl,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth phải được sử dụng bên trong AuthProvider')
  }
  return ctx
}
