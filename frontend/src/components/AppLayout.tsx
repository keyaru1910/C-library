import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getRoleLabel } from '../utils/labels'
import {
  AuditIcon,
  BarcodeIcon,
  BookmarkIcon,
  CatalogIcon,
  ChartIcon,
  CirculationIcon,
  LibraryLogoIcon,
  LogoutIcon,
  MoonIcon,
  PortalIcon,
  ReadersIcon,
  SunIcon,
} from './Icons'

export function AppLayout() {
  const { user, isStaff, isAdminOrManagement, logout } = useAuth()
  const location = useLocation()
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  )
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false
    return localStorage.getItem('theme') === 'dark'
  })

  useEffect(() => {
    const root = document.documentElement
    if (darkMode) {
      root.classList.add('dark')
      localStorage.setItem('theme', 'dark')
    } else {
      root.classList.remove('dark')
      localStorage.setItem('theme', 'light')
    }
  }, [darkMode])

  useEffect(() => {
    const handleOnline = () => setIsOffline(false)
    const handleOffline = () => setIsOffline(true)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const navItems = [
    ...(isStaff
      ? [
          {
            to: '/circulation',
            label: 'Quầy Mượn / Trả',
            icon: CirculationIcon,
          },
          {
            to: '/scanner',
            label: 'Quét sách (Camera)',
            icon: BarcodeIcon,
          },
        ]
      : []),
    { to: '/catalog', label: 'Danh mục & Kho sách', icon: CatalogIcon },
    ...(isStaff || isAdminOrManagement
      ? [
          { to: '/readers', label: 'Bạn đọc & Lớp học', icon: ReadersIcon },
          {
            to: '/reservations',
            label: 'Đặt trước & Phạt',
            icon: BookmarkIcon,
          },
          { to: '/reports', label: 'Báo cáo & Xuất CSV', icon: ChartIcon },
        ]
      : []),
    ...(!isStaff
      ? [{ to: '/portal', label: 'Cổng bạn đọc', icon: PortalIcon }]
      : []),
    ...(isAdminOrManagement
      ? [{ to: '/audit', label: 'Nhật ký hệ thống', icon: AuditIcon }]
      : []),
  ]

  const currentNav = navItems.find((item) =>
    location.pathname.startsWith(item.to)
  )
  const pageTitle = currentNav?.label ?? 'C library'

  const currentDateText = new Date().toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })

  const avatarInitial = user?.username ? user.username[0].toUpperCase() : 'U'

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F6F7F8] text-[#111827]">
      {/* Thanh điều hướng bên trái rộng 220px (chỉ hiển thị trên màn hình >= md) */}
      <aside className="hidden md:flex md:w-[220px] md:fixed md:inset-y-0 bg-white border-r border-[#D9DDE3] flex-col z-20">
        {/* Phần 1: Logo & Tên hệ thống (luôn 1 dòng, không có nút Đăng xuất bên cạnh) */}
        <div className="flex items-center px-4 h-[52px] border-b border-[#D9DDE3]">
          <div className="flex items-center gap-2.5 min-w-0">
            <LibraryLogoIcon className="w-7 h-7 shrink-0" />
            <span className="text-[16px] font-bold tracking-tight text-[#111827] whitespace-nowrap">
              C library
            </span>
          </div>
        </div>

        {/* Phần 2: Menu điều hướng */}
        <nav className="py-2 flex flex-col gap-0.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-4 py-2.5 text-[14px] whitespace-nowrap transition-colors border-l-[3px] ${
                    isActive
                      ? 'bg-[#EBF5F1] dark:bg-[#007A55]/20 border-[#007A55] text-[#007A55] font-semibold'
                      : 'border-transparent text-[#5B6472] hover:bg-[#F6F7F8] hover:text-[#111827] font-medium'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        {/* Phần 3: Nút chuyển chế độ sáng / tối (Dark mode) */}
        <div className="mt-auto px-3 py-2 border-t border-[#D9DDE3]">
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-[6px] text-[13px] font-medium text-[#5B6472] hover:bg-[#F6F7F8] hover:text-[#111827] transition-colors"
          >
            <span className="flex items-center gap-2">
              {darkMode ? (
                <SunIcon className="w-4 h-4 text-[#007A55]" />
              ) : (
                <MoonIcon className="w-4 h-4" />
              )}
              <span>{darkMode ? 'Giao diện sáng' : 'Giao diện tối'}</span>
            </span>
            <span
              className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                darkMode ? 'bg-[#007A55] justify-end' : 'bg-[#D9DDE3] justify-start'
              }`}
            >
              <span className="w-3.5 h-3.5 rounded-full bg-white block" />
            </span>
          </button>
        </div>

        {/* Phần 4: Thông tin tài khoản & Đăng xuất */}
        <div className="p-3 border-t border-[#D9DDE3] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[6px] bg-[#EBF5F1] dark:bg-[#007A55]/20 border border-[#BFE3D5] dark:border-[#007A55]/40 text-[#007A55] flex items-center justify-center text-[13px] font-bold shrink-0">
              {avatarInitial}
            </div>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#111827] truncate">
                {user?.username}
              </div>
              <div className="text-[12px] text-[#5B6472] truncate">
                {getRoleLabel(user?.role)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Đăng xuất"
            className="p-1.5 rounded-[6px] text-[#5B6472] hover:text-[#DC2626] hover:bg-[#F6F7F8] transition-colors"
          >
            <LogoutIcon className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Khu vực nội dung chính */}
      <div className="flex-1 md:ml-[220px] flex flex-col min-w-0">
        {/* Top bar gọn nhẹ cho điện thoại */}
        <header className="md:hidden h-[52px] bg-white border-b border-[#D9DDE3] px-3.5 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2 min-w-0">
            <LibraryLogoIcon className="w-6 h-6 shrink-0" />
            <span className="text-[15px] font-bold text-[#111827] truncate">
              {pageTitle}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isOffline && (
              <span className="px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-[11px] font-semibold">
                Offline
              </span>
            )}
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Đổi giao diện sáng tối"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5B6472] hover:bg-[#F6F7F8]"
            >
              {darkMode ? (
                <SunIcon className="w-4 h-4 text-[#007A55]" />
              ) : (
                <MoonIcon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Đăng xuất"
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[#5B6472] hover:text-[#DC2626] hover:bg-[#F6F7F8]"
            >
              <LogoutIcon className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Header trên màn hình lớn */}
        <header className="hidden md:flex h-[52px] bg-white border-b border-[#D9DDE3] px-6 items-center justify-between sticky top-0 z-10">
          <h1 className="text-[18px] font-bold text-[#111827]">{pageTitle}</h1>
          <div className="flex items-center gap-3">
            {isOffline && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-[13px] font-medium">
                Mất kết nối mạng
              </span>
            )}
            <span className="text-[13px] text-[#5B6472] capitalize">
              {currentDateText}
            </span>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-4 md:p-5 pb-20 md:pb-5 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Thanh điều hướng dưới đáy màn hình cho điện thoại (Bottom Navigation) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#D9DDE3] flex items-stretch overflow-x-auto shadow-[0_-2px_10px_rgba(0,0,0,0.04)]">
        {navItems.map((item) => {
          const Icon = item.icon
          const shortLabel =
            item.to === '/circulation'
              ? 'Mượn/Trả'
              : item.to === '/scanner'
                ? 'Chụp/Quét'
                : item.to === '/catalog'
                  ? 'Kho sách'
                  : item.to === '/readers'
                    ? 'Bạn đọc'
                    : item.to === '/reservations'
                      ? 'Đặt & Phạt'
                      : item.to === '/reports'
                        ? 'Báo cáo'
                        : item.to === '/portal'
                          ? 'Cổng đọc'
                          : 'Nhật ký'
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex-1 min-w-[68px] flex flex-col items-center justify-center gap-1 py-2 px-1 text-[11px] transition-colors ${
                  isActive
                    ? 'text-[#007A55] font-semibold bg-[#EBF5F1]/60'
                    : 'text-[#5B6472] font-medium'
                }`
              }
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="truncate max-w-full">{shortLabel}</span>
            </NavLink>
          )
        })}
      </nav>
    </div>
  )
}
