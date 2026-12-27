import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import type { CopyStatus, LoanItemStatus, UserRole } from '../types/library'

const THEME_STORAGE_KEY = 'clibrary_mobile_theme'

export interface ThemePalette {
  isDark: boolean
  background: string
  surface: string
  surfaceAlt: string
  border: string
  text: string
  textSecondary: string
  textMuted: string
  primary: string
  primarySoft: string
  primaryBorder: string
  danger: string
  dangerSoft: string
  dangerBorder: string
  warning: string
  warningSoft: string
  info: string
  infoSoft: string
}

export const LIGHT_THEME: ThemePalette = {
  isDark: false,
  background: '#F6F7F8',
  surface: '#FFFFFF',
  surfaceAlt: '#F8FAFC',
  border: '#D9DDE3',
  text: '#111827',
  textSecondary: '#5B6472',
  textMuted: '#9CA3AF',
  primary: '#007A55',
  primarySoft: '#EBF5F1',
  primaryBorder: '#BFE3D5',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  warning: '#D97706',
  warningSoft: '#FFFBEB',
  info: '#2563EB',
  infoSoft: '#EFF6FF',
}

export const DARK_THEME: ThemePalette = {
  isDark: true,
  background: '#0F172A',
  surface: '#1E293B',
  surfaceAlt: '#0F172A',
  border: '#334155',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  primary: '#10B981',
  primarySoft: '#064E3B',
  primaryBorder: '#065F46',
  danger: '#F87171',
  dangerSoft: '#450A0A',
  dangerBorder: '#7F1D1D',
  warning: '#FBBF24',
  warningSoft: '#451A03',
  info: '#60A5FA',
  infoSoft: '#1E3A8A',
}

export const COPY_STATUS_LABELS: Record<
  CopyStatus,
  { label: string; color: string }
> = {
  AVAILABLE: { label: 'Sẵn sàng', color: '#007A55' },
  BORROWED: { label: 'Đang mượn', color: '#D97706' },
  RESERVED: { label: 'Đã đặt trước', color: '#2563EB' },
  LOST: { label: 'Bị mất', color: '#DC2626' },
  DAMAGED: { label: 'Hư hỏng', color: '#DC2626' },
  RETIRED: { label: 'Ngừng lưu hành', color: '#6B7280' },
}

export const LOAN_STATUS_LABELS: Record<
  LoanItemStatus,
  { label: string; color: string }
> = {
  PENDING_BORROW: { label: 'Chờ duyệt mượn', color: '#D97706' },
  BORROWED: { label: 'Đang mượn', color: '#007A55' },
  RETURN_REQUESTED: { label: 'Chờ xác nhận trả', color: '#2563EB' },
  RETURNED: { label: 'Đã trả', color: '#6B7280' },
  OVERDUE: { label: 'Quá hạn', color: '#DC2626' },
  REJECTED: { label: 'Từ chối', color: '#DC2626' },
  LOST: { label: 'Bị mất', color: '#DC2626' },
}

export function getRoleLabel(role?: UserRole | string | null): string {
  switch (role) {
    case 'ADMIN':
      return 'Quản trị viên'
    case 'LIBRARIAN':
      return 'Thủ thư'
    case 'MANAGEMENT':
      return 'Ban quản lý'
    case 'TEACHER':
      return 'Giảng viên'
    case 'STUDENT':
      return 'Sinh viên'
    case 'MEMBER':
      return 'Bạn đọc'
    default:
      return role || 'Thành viên'
  }
}

interface ThemeContextValue {
  theme: ThemePalette
  isDark: boolean
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [isDark, setIsDark] = useState(false)

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((saved) => {
        if (saved === 'dark') setIsDark(true)
      })
      .catch(() => {})
  }, [])

  const toggleTheme = () => {
    setIsDark((prev) => {
      const next = !prev
      void AsyncStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light')
      return next
    })
  }

  return (
    <ThemeContext.Provider
      value={{
        theme: isDark ? DARK_THEME : LIGHT_THEME,
        isDark,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme phải được sử dụng bên trong ThemeProvider')
  }
  return ctx
}
