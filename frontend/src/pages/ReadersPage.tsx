import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { SearchIcon } from '../components/Icons'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import type {
  PageResponse,
  Reader,
  ReaderType,
  SchoolClass,
} from '../types/library'
import { getCardStatusBadge, getReaderTypeLabel } from '../utils/labels'

export function ReadersPage() {
  const { isStaff } = useAuth()
  const [readers, setReaders] = useState<Reader[]>([])
  const [classes, setClasses] = useState<SchoolClass[]>([])
  const [keyword, setKeyword] = useState('')
  const [message, setMessage] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  const [showAddReader, setShowAddReader] = useState(false)
  const [readerCode, setReaderCode] = useState('')
  const [fullName, setFullName] = useState('')
  const [readerType, setReaderType] = useState<ReaderType>('STUDENT')
  const [classId, setClassId] = useState('')
  const [email, setEmail] = useState('')

  const [className, setClassName] = useState('')
  const [academicYear, setAcademicYear] = useState('2026-2027')

  const loadData = async (kw = keyword) => {
    try {
      const [rData, cData] = await Promise.all([
        api<PageResponse<Reader>>(
          `/readers?keyword=${encodeURIComponent(kw)}&size=30`
        ),
        api<SchoolClass[]>('/classes'),
      ])
      setReaders(rData.content)
      setClasses(cData)
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được dữ liệu bạn đọc',
      })
    }
  }

  useEffect(() => {
    void loadData('')
  }, [])

  const handleCreateClass = async (e: FormEvent) => {
    e.preventDefault()
    setMessage(null)
    try {
      await api<SchoolClass>('/classes', {
        method: 'POST',
        body: JSON.stringify({
          name: className.trim(),
          academicYear: academicYear.trim(),
          active: true,
        }),
      })
      setClassName('')
      setMessage({ type: 'ok', text: 'Đã tạo lớp học mới' })
      await loadData()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Tạo lớp thất bại',
      })
    }
  }

  const handleCreateReader = async (e: FormEvent) => {
    e.preventDefault()
    setMessage(null)
    try {
      await api<Reader>('/readers', {
        method: 'POST',
        body: JSON.stringify({
          readerCode: readerCode.trim(),
          fullName: fullName.trim(),
          readerType,
          classId: classId ? Number(classId) : null,
          email: email.trim() || null,
          cardStatus: 'ACTIVE',
        }),
      })
      setReaderCode('')
      setFullName('')
      setEmail('')
      setShowAddReader(false)
      setMessage({ type: 'ok', text: 'Đã thêm hồ sơ bạn đọc mới' })
      await loadData()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Thêm bạn đọc thất bại',
      })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void loadData(keyword)
          }}
          className="flex gap-2 flex-1 max-w-md"
        >
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm theo mã bạn đọc hoặc họ tên..."
              className="ui-input w-full pl-9"
            />
          </div>
          <button type="submit" className="ui-btn-secondary shrink-0">
            Tìm kiếm
          </button>
        </form>

        {isStaff && (
          <button
            onClick={() => setShowAddReader((v) => !v)}
            className="ui-btn-primary shrink-0"
          >
            {showAddReader ? 'Đóng biểu mẫu' : '+ Thêm bạn đọc'}
          </button>
        )}
      </div>

      {message && (
        <div
          className={`rounded-[6px] px-3.5 py-2.5 text-[13px] font-medium border flex items-center justify-between gap-3 ${
            message.type === 'ok'
              ? 'bg-[#EBF5F1] border-[#BFE3D5] text-[#007A55]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
          }`}
        >
          <span>{message.text}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-[13px] font-semibold underline"
          >
            Đóng
          </button>
        </div>
      )}

      {isStaff && (
        <form
          onSubmit={handleCreateClass}
          className="ui-card p-3 flex flex-wrap gap-2 items-center"
        >
          <span className="text-[13px] font-semibold text-[#5B6472] mr-1">
            Thêm lớp nhanh:
          </span>
          <input
            type="text"
            required
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="Tên lớp (VD: 10A1)"
            className="ui-input"
          />
          <input
            type="text"
            required
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            placeholder="Năm học"
            className="ui-input w-32"
          />
          <button type="submit" className="ui-btn-secondary">
            + Thêm lớp
          </button>
        </form>
      )}

      {showAddReader && isStaff && (
        <form
          onSubmit={handleCreateReader}
          className="ui-card p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          <input
            type="text"
            required
            value={readerCode}
            onChange={(e) => setReaderCode(e.target.value)}
            placeholder="Mã thẻ bạn đọc *"
            className="ui-input"
          />
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Họ và tên *"
            className="ui-input"
          />
          <select
            value={readerType}
            onChange={(e) => setReaderType(e.target.value as ReaderType)}
            className="ui-input"
          >
            <option value="STUDENT">Học sinh</option>
            <option value="TEACHER">Giáo viên</option>
            <option value="STAFF">Nhân viên</option>
          </select>
          <select
            value={classId}
            onChange={(e) => setClassId(e.target.value)}
            className="ui-input"
          >
            <option value="">-- Chọn lớp --</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.academicYear})
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Thư điện tử"
              className="ui-input flex-1 min-w-0"
            />
            <button type="submit" className="ui-btn-primary shrink-0">
              Lưu
            </button>
          </div>
        </form>
      )}

      <div className="ui-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left">
            <thead className="bg-[#F6F7F8] text-[13px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
              <tr className="h-9">
                <th className="px-4">Mã bạn đọc</th>
                <th className="px-4">Họ và tên</th>
                <th className="px-4">Đối tượng / Lớp</th>
                <th className="px-4">Trạng thái thẻ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {readers.map((r) => (
                <tr key={r.id} className="h-10 hover:bg-[#F6F7F8] transition-colors">
                  <td className="px-4 py-2 font-semibold text-[#111827]">
                    {r.readerCode}
                  </td>
                  <td className="px-4 py-2">
                    <div className="font-semibold text-[#111827]">{r.fullName}</div>
                    {r.email && (
                      <div className="text-[12px] text-[#5B6472]">{r.email}</div>
                    )}
                  </td>
                  <td className="px-4 py-2 text-[13px] text-[#5B6472]">
                    <span className="font-medium text-[#111827]">
                      {getReaderTypeLabel(r.readerType)}
                    </span>
                    {r.className ? ` • Lớp ${r.className}` : ''}
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge badge={getCardStatusBadge(r.cardStatus)} />
                  </td>
                </tr>
              ))}
              {readers.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-10 text-center text-[#5B6472]"
                  >
                    Chưa có hồ sơ bạn đọc nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
