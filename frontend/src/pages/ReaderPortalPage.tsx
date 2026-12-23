import { useEffect, useState } from 'react'
import { api } from '../api'
import { StatusBadge } from '../components/StatusBadge'
import type {
  Fine,
  LoanItem,
  PageResponse,
  Reader,
  Reservation,
} from '../types/library'
import {
  getCardStatusBadge,
  getFineStatusBadge,
  getLoanItemStatusBadge,
  getReaderTypeLabel,
  getReservationStatusBadge,
} from '../utils/labels'

export function ReaderPortalPage() {
  const [profile, setProfile] = useState<Reader | null>(null)
  const [loans, setLoans] = useState<LoanItem[]>([])
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [fines, setFines] = useState<Fine[]>([])
  const [error, setError] = useState<string | null>(null)

  const loadPortal = async () => {
    setError(null)
    try {
      const [p, l, r, f] = await Promise.all([
        api<Reader>('/portal/profile'),
        api<PageResponse<LoanItem>>('/portal/loans?size=20'),
        api<Reservation[]>('/reservations/me'),
        api<PageResponse<Fine>>('/portal/fines?size=20'),
      ])
      setProfile(p)
      setLoans(l.content)
      setReservations(r)
      setFines(f.content)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không tải được thông tin cổng bạn đọc'
      )
    }
  }

  useEffect(() => {
    void loadPortal()
  }, [])

  const cancelMyReservation = async (id: number) => {
    try {
      await api(`/reservations/${id}`, { method: 'DELETE' })
      await loadPortal()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hủy đặt trước thất bại')
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-[6px] bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3.5 py-2.5 text-[13px] font-medium">
          {error}
        </div>
      )}

      {profile && (
        <div className="ui-card p-4 flex flex-wrap justify-between items-center gap-4">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-wide text-[#5B6472]">
              Thẻ bạn đọc • {profile.readerCode}
            </div>
            <div className="text-[16px] font-bold text-[#111827] mt-0.5">
              {profile.fullName}
            </div>
            <div className="text-[13px] text-[#5B6472] mt-0.5">
              {getReaderTypeLabel(profile.readerType)}
              {profile.className ? ` • Lớp ${profile.className}` : ''}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[13px] text-[#5B6472]">Trạng thái thẻ:</span>
            <StatusBadge badge={getCardStatusBadge(profile.cardStatus)} />
          </div>
        </div>
      )}

      <section className="ui-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#D9DDE3] font-bold text-[#111827] text-[14px]">
          Sách đang mượn & Lịch sử mượn
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left">
            <thead className="bg-[#F6F7F8] text-[13px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
              <tr className="h-9">
                <th className="px-4">Đầu sách</th>
                <th className="px-4">Mã vạch</th>
                <th className="px-4">Hạn trả</th>
                <th className="px-4">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {loans.map((item) => (
                <tr key={item.id} className="h-10 hover:bg-[#F6F7F8] transition-colors">
                  <td className="px-4 py-2 font-semibold text-[#111827]">
                    {item.bookTitle}
                  </td>
                  <td className="px-4 py-2 text-[#5B6472]">{item.barcode}</td>
                  <td className="px-4 py-2 text-[#5B6472] tabular-nums">
                    {item.dueDate}
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge badge={getLoanItemStatusBadge(item.status)} />
                  </td>
                </tr>
              ))}
              {loans.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-10 text-center text-[#5B6472]"
                  >
                    Bạn chưa có lượt mượn nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-4">
        <section className="ui-card p-4 space-y-2.5">
          <h2 className="font-bold text-[#111827] text-[14px]">
            Đặt trước của tôi
          </h2>
          {reservations.map((r) => (
            <div
              key={r.id}
              className="bg-[#F6F7F8] border border-[#D9DDE3] rounded-[6px] px-3 py-2 flex justify-between items-center gap-3 text-[13px]"
            >
              <div>
                <div className="font-semibold text-[#111827]">{r.bookTitle}</div>
                <div className="text-[12px] text-[#5B6472] mt-1 flex items-center gap-2">
                  <span>Vị trí #{r.queuePosition}</span>
                  <StatusBadge badge={getReservationStatusBadge(r.status)} />
                </div>
              </div>
              {(r.status === 'WAITING' || r.status === 'READY') && (
                <button
                  onClick={() => void cancelMyReservation(r.id)}
                  className="text-[13px] font-medium text-[#DC2626] hover:underline shrink-0"
                >
                  Hủy đặt
                </button>
              )}
            </div>
          ))}
          {reservations.length === 0 && (
            <p className="text-[13px] text-[#5B6472] py-4 text-center">
              Bạn chưa đặt trước sách nào.
            </p>
          )}
        </section>

        <section className="ui-card p-4 space-y-2.5">
          <h2 className="font-bold text-[#111827] text-[14px]">
            Khoản phạt cá nhân
          </h2>
          {fines.map((f) => (
            <div
              key={f.id}
              className="bg-[#F6F7F8] border border-[#D9DDE3] rounded-[6px] px-3 py-2 flex justify-between items-center gap-3 text-[13px]"
            >
              <div>
                <div className="font-bold text-[#111827] tabular-nums">
                  {Number(f.amount).toLocaleString('vi-VN')} đ
                </div>
                <div className="text-[12px] text-[#5B6472] mt-0.5">{f.reason}</div>
              </div>
              <StatusBadge badge={getFineStatusBadge(f.status)} />
            </div>
          ))}
          {fines.length === 0 && (
            <p className="text-[13px] text-[#5B6472] py-4 text-center">
              Không có khoản phạt nào.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
