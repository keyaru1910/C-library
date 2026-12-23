import { useEffect, useState } from 'react'
import { api } from '../api'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import type { Fine, PageResponse, Reservation } from '../types/library'
import {
  getFineStatusBadge,
  getReservationStatusBadge,
} from '../utils/labels'

export function ReservationsAndFinesPage() {
  const { isStaff } = useAuth()
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [fines, setFines] = useState<Fine[]>([])
  const [message, setMessage] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  const loadAll = async () => {
    try {
      const [resData, fineData] = await Promise.all([
        api<PageResponse<Reservation>>('/reservations?size=30'),
        api<PageResponse<Fine>>('/circulation/fines?size=30'),
      ])
      setReservations(resData.content)
      setFines(fineData.content)
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được dữ liệu',
      })
    }
  }

  useEffect(() => {
    void loadAll()
  }, [])

  const actionReservation = async (
    id: number,
    action: 'ready' | 'fulfill' | 'cancel'
  ) => {
    setMessage(null)
    try {
      if (action === 'cancel') {
        await api(`/reservations/${id}`, { method: 'DELETE' })
      } else {
        await api(`/reservations/${id}/${action}`, { method: 'POST' })
      }
      setMessage({ type: 'ok', text: 'Đã cập nhật trạng thái đặt trước' })
      await loadAll()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cập nhật thất bại',
      })
    }
  }

  const actionFine = async (id: number, action: 'pay' | 'waive') => {
    setMessage(null)
    try {
      await api(`/circulation/fines/${id}/${action}`, { method: 'POST' })
      setMessage({ type: 'ok', text: 'Đã xử lý khoản phạt thành công' })
      await loadAll()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xử lý khoản phạt thất bại',
      })
    }
  }

  return (
    <div className="space-y-4">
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

      {/* Danh sách đặt trước */}
      <section className="ui-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#D9DDE3] font-bold text-[#111827] text-[14px]">
          Danh sách đặt trước sách
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left">
            <thead className="bg-[#F6F7F8] text-[13px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
              <tr className="h-9">
                <th className="px-4">Đầu sách</th>
                <th className="px-4">Bạn đọc</th>
                <th className="px-4">Thứ tự hàng đợi</th>
                <th className="px-4">Trạng thái</th>
                {isStaff && <th className="px-4 text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {reservations.map((r) => (
                <tr key={r.id} className="h-10 hover:bg-[#F6F7F8] transition-colors">
                  <td className="px-4 py-2 font-semibold text-[#111827]">
                    {r.bookTitle}
                  </td>
                  <td className="px-4 py-2 text-[#111827]">
                    {r.readerName}{' '}
                    <span className="text-[#5B6472]">({r.readerCode})</span>
                  </td>
                  <td className="px-4 py-2 font-medium text-[#111827]">
                    #{r.queuePosition}
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge badge={getReservationStatusBadge(r.status)} />
                  </td>
                  {isStaff && (
                    <td className="px-4 py-2 text-right space-x-3 whitespace-nowrap">
                      {r.status === 'WAITING' && (
                        <button
                          onClick={() => void actionReservation(r.id, 'ready')}
                          className="text-[13px] font-medium text-[#007A55] hover:underline"
                        >
                          Báo sẵn sàng
                        </button>
                      )}
                      {(r.status === 'WAITING' || r.status === 'READY') && (
                        <>
                          <button
                            onClick={() =>
                              void actionReservation(r.id, 'fulfill')
                            }
                            className="text-[13px] font-medium text-[#111827] hover:underline"
                          >
                            Đã nhận sách
                          </button>
                          <button
                            onClick={() => void actionReservation(r.id, 'cancel')}
                            className="text-[13px] font-medium text-[#DC2626] hover:underline"
                          >
                            Hủy
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {reservations.length === 0 && (
                <tr>
                  <td
                    colSpan={isStaff ? 5 : 4}
                    className="px-4 py-10 text-center text-[#5B6472]"
                  >
                    Chưa có yêu cầu đặt trước nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Danh sách khoản phạt */}
      <section className="ui-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#D9DDE3] font-bold text-[#111827] text-[14px]">
          Danh sách khoản phạt quá hạn
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left">
            <thead className="bg-[#F6F7F8] text-[13px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
              <tr className="h-9">
                <th className="px-4">Bạn đọc</th>
                <th className="px-4">Lý do</th>
                <th className="px-4">Số tiền</th>
                <th className="px-4">Trạng thái</th>
                {isStaff && <th className="px-4 text-right">Thao tác</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {fines.map((f) => (
                <tr key={f.id} className="h-10 hover:bg-[#F6F7F8] transition-colors">
                  <td className="px-4 py-2 font-semibold text-[#111827]">
                    {f.readerName}{' '}
                    <span className="font-normal text-[#5B6472]">
                      ({f.readerCode})
                    </span>
                  </td>
                  <td className="px-4 py-2 text-[#5B6472]">{f.reason}</td>
                  <td className="px-4 py-2 font-bold text-[#DC2626] tabular-nums">
                    {Number(f.amount).toLocaleString('vi-VN')} đ
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge badge={getFineStatusBadge(f.status)} />
                  </td>
                  {isStaff && (
                    <td className="px-4 py-2 text-right space-x-3 whitespace-nowrap">
                      {f.status === 'UNPAID' && (
                        <>
                          <button
                            onClick={() => void actionFine(f.id, 'pay')}
                            className="text-[13px] font-medium text-[#007A55] hover:underline"
                          >
                            Đã thu tiền
                          </button>
                          <button
                            onClick={() => void actionFine(f.id, 'waive')}
                            className="text-[13px] font-medium text-[#5B6472] hover:underline"
                          >
                            Miễn giảm
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {fines.length === 0 && (
                <tr>
                  <td
                    colSpan={isStaff ? 5 : 4}
                    className="px-4 py-10 text-center text-[#5B6472]"
                  >
                    Không có khoản phạt nào.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
