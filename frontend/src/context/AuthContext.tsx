import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react'
import { api } from '../api'
import type { AuthUser, UserRole } from '../types/library'

interface AuthContextValue {
  user: AuthUser | null
  isStaff: boolean
  isAdminOrManagement: boolean
  login: (username: string, password: string) => Promise<void>
  register: (username: string, password: string, fullName?: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

function loadStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem('user')
    const token = localStorage.getItem('token')
    if (!raw || !token) return null
    return JSON.parse(raw) as AuthUser
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadStoredUser)

  const login = async (username: string, password: string) => {
    const data = await api<{ token: string; username: string; role: UserRole }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }
    )
    const nextUser: AuthUser = { username: data.username, role: data.role }
    localStorage.setItem('token', data.token)
    localStorage.setItem('user', JSON.stringify(nextUser))
    setUser(nextUser)
  }

  // Đăng ký tài khoản mới và tự động đăng nhập
  const register = async (username: string, password: string, fullName?: string) => {
    const data = await api<{ token: string; username: string; role: UserRole }>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({
          username,
          password,
          fullName: fullName?.trim() || undefined,
        }),
      }
    )
    const nextUser: AuthUser = { username: data.username, role: data.role }
    localStorage.setItem('token', data.token)
    localStorage.setItem('user', JSON.stringify(nextUser))
    setUser(nextUser)
  }

  const logout = () => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setUser(null)
  }

  const isStaff =
    user?.role === 'ADMIN' || user?.role === 'LIBRARIAN'
  const isAdminOrManagement =
    user?.role === 'ADMIN' || user?.role === 'MANAGEMENT'

  return (
    <AuthContext.Provider
      value={{ user, isStaff, isAdminOrManagement, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
