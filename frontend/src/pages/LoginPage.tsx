import { useState, type FormEvent } from 'react'
import { EyeIcon, EyeOffIcon, LibraryLogoIcon } from '../components/Icons'
import { useAuth } from '../context/AuthContext'

export function LoginPage() {
  const { login, register } = useAuth()
  const [isRegisterMode, setIsRegisterMode] = useState(false)
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const toggleMode = () => {
    setIsRegisterMode((prev) => !prev)
    setError(null)
    setFullName('')
    setPassword('')
    setConfirmPassword('')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (isRegisterMode && password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp')
      return
    }

    setLoading(true)
    try {
      if (isRegisterMode) {
        await register(username.trim(), password, fullName.trim())
      } else {
        await login(username.trim(), password)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRegisterMode
            ? 'Đăng ký tài khoản thất bại, vui lòng thử lại'
            : 'Đăng nhập thất bại, vui lòng thử lại'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6F7F8] p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-[360px] bg-white border border-[#D9DDE3] rounded-[8px] p-6"
      >
        <div className="flex items-center gap-3 mb-6">
          <LibraryLogoIcon className="w-9 h-9 shrink-0" />
          <div>
            <div className="text-[20px] font-bold text-[#111827] leading-tight">
              C library
            </div>
            <div className="text-[13px] text-[#5B6472]">
              Hệ thống Quản lý Thư viện
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3 py-2 text-[13px] font-medium">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold text-[#111827] mb-1.5">
              Tên đăng nhập
            </label>
            <input
              type="text"
              required
              autoFocus
              minLength={isRegisterMode ? 3 : undefined}
              maxLength={isRegisterMode ? 50 : undefined}
              pattern={isRegisterMode ? '[A-Za-z0-9._-]+' : undefined}
              title={
                isRegisterMode
                  ? 'Từ 3-50 ký tự, chỉ gồm chữ cái, số, dấu chấm, gạch dưới hoặc gạch ngang'
                  : undefined
              }
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Nhập tên đăng nhập"
              className="ui-input w-full"
            />
          </div>

          {isRegisterMode && (
            <div>
              <label className="block text-[13px] font-semibold text-[#111827] mb-1.5">
                Họ và tên
              </label>
              <input
                type="text"
                maxLength={150}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nhập họ tên (hiển thị trên thẻ bạn đọc)"
                className="ui-input w-full"
              />
            </div>
          )}

          <div>
            <label className="block text-[13px] font-semibold text-[#111827] mb-1.5">
              Mật khẩu
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isRegisterMode ? 8 : undefined}
                maxLength={isRegisterMode ? 72 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isRegisterMode ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'}
                className="ui-input w-full pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-[6px] text-[#5B6472] hover:text-[#111827] transition-colors"
              >
                {showPassword ? (
                  <EyeOffIcon className="w-4 h-4" />
                ) : (
                  <EyeIcon className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {isRegisterMode && (
            <div>
              <label className="block text-[13px] font-semibold text-[#111827] mb-1.5">
                Xác nhận mật khẩu
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                maxLength={72}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu"
                className="ui-input w-full"
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="ui-btn-primary w-full mt-5"
        >
          {loading
            ? isRegisterMode
              ? 'Đang tạo tài khoản...'
              : 'Đang đăng nhập...'
            : isRegisterMode
              ? 'Đăng ký tài khoản'
              : 'Đăng nhập'}
        </button>

        <div className="mt-4 pt-4 border-t border-[#D9DDE3] text-center text-[13px] text-[#5B6472]">
          {isRegisterMode ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
          <button
            type="button"
            onClick={toggleMode}
            className="font-semibold text-[#007A55] hover:underline"
          >
            {isRegisterMode ? 'Đăng nhập' : 'Đăng ký tài khoản'}
          </button>
        </div>
      </form>
    </div>
  )
}
