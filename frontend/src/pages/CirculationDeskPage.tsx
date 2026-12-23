import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { BarcodeIcon, RefreshIcon } from '../components/Icons'
import { StatusBadge } from '../components/StatusBadge'
import type {
  Loan,
  LoanItem,
  PageResponse,
  Reader,
} from '../types/library'
import {
  getCardStatusBadge,
  getLoanItemStatusBadge,
  getReaderTypeLabel,
} from '../utils/labels'

type DeskTab = 'borrow' | 'return'

export function CirculationDeskPage() {
  const [activeTab, setActiveTab] = useState<DeskTab>('borrow')

  const [readerCode, setReaderCode] = useState('')
  const [reader, setReader] = useState<Reader | null>(null)
  const [lookingUpReader, setLookingUpReader] = useState(false)

  const [barcodeInput, setBarcodeInput] = useState('')
  const [barcodes, setBarcodes] = useState<string[]>([])
  const [note, setNote] = useState('')

  const [returnBarcode, setReturnBarcode] = useState('')
  const [loans, setLoans] = useState<Loan[]>([])
  const [loadingLoans, setLoadingLoans] = useState(false)
  const [message, setMessage] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)
  const [busy, setBusy] = useState(false)

  const readerCodeRef = useRef<HTMLInputElement>(null)
  const bookBarcodeRef = useRef<HTMLInputElement>(null)
  const returnBarcodeRef = useRef<HTMLInputElement>(null)

  const loadLoans = async () => {
    setLoadingLoans(true)
    try {
      const data = await api<PageResponse<Loan>>('/circulation/loans?size=15')
      setLoans(data.content)
    } catch (err) {
      setMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không tải được danh sách phiếu mượn',
      })
    } finally {
      setLoadingLoans(false)
    }
  }

  useEffect(() => {
    void loadLoans()
  }, [])

  // Tự động đặt con trỏ vào ô quét phù hợp khi chuyển tab
  useEffect(() => {
    if (activeTab === 'borrow') {
      if (reader) {
        bookBarcodeRef.current?.focus()
      } else {
        readerCodeRef.current?.focus()
      }
    } else {
      returnBarcodeRef.current?.focus()
    }
  }, [activeTab])

  const lookupReader = async (e: FormEvent) => {
    e.preventDefault()
    const code = readerCode.trim()
    if (!code) {
      readerCodeRef.current?.focus()
      return
    }
    setLookingUpReader(true)
    setMessage(null)
    try {
      const r = await api<Reader>(`/readers/code/${encodeURIComponent(code)}`)
      setReader(r)
      bookBarcodeRef.current?.focus()
    } catch (err) {
      setReader(null)
      setMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : `Không tìm thấy bạn đọc có mã "${code}"`,
      })
      readerCodeRef.current?.focus()
    } finally {
      setLookingUpReader(false)
    }
  }

  const addBarcode = (e: FormEvent) => {
    e.preventDefault()
    const code = barcodeInput.trim()
    if (!code) {
      bookBarcodeRef.current?.focus()
      return
    }
    if (!barcodes.includes(code)) {
      setBarcodes((prev) => [...prev, code])
    }
    setBarcodeInput('')
    bookBarcodeRef.current?.focus()
  }

  const submitLoan = async () => {
    if (!reader || barcodes.length === 0) return
    setBusy(true)
    setMessage(null)
    try {
      const created = await api<Loan>('/circulation/loans', {
        method: 'POST',
        body: JSON.stringify({
          readerCode: reader.readerCode,
          barcodes,
          note: note.trim() || null,
        }),
      })
      setMessage({
        type: 'ok',
        text: `Đã lập phiếu mượn ${created.loanCode} (${created.items.length} cuốn) cho ${created.readerName}`,
      })
      setBarcodes([])
      setNote('')
      bookBarcodeRef.current?.focus()
      await loadLoans()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lập phiếu mượn thất bại',
      })
      bookBarcodeRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  const handleReturnByBarcode = async (e: FormEvent) => {
    e.preventDefault()
    const code = returnBarcode.trim()
    if (!code) {
      returnBarcodeRef.current?.focus()
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const item = await api<LoanItem>('/circulation/return-by-barcode', {
        method: 'POST',
        body: JSON.stringify({ barcode: code }),
      })
      setMessage({
        type: 'ok',
        text: `Đã trả sách "${item.bookTitle}" (Mã vạch: ${item.barcode})`,
      })
      setReturnBarcode('')
      returnBarcodeRef.current?.focus()
      await loadLoans()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Trả sách thất bại',
      })
      returnBarcodeRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  const handleReturnItem = async (loanId: number, itemId: number) => {
    setMessage(null)
    try {
      const item = await api<LoanItem>(
        `/circulation/loans/${loanId}/items/${itemId}/return`,
        { method: 'POST' }
      )
      setMessage({ type: 'ok', text: `Đã trả bản sách ${item.barcode}` })
      await loadLoans()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Trả sách thất bại',
      })
    }
  }

  const handleRenewItem = async (loanId: number, itemId: number) => {
    setMessage(null)
    try {
      const item = await api<LoanItem>(
        `/circulation/loans/${loanId}/items/${itemId}/renew`,
        { method: 'POST' }
      )
      setMessage({
        type: 'ok',
        text: `Đã gia hạn bản sách ${item.barcode} đến ${item.dueDate}`,
      })
      await loadLoans()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gia hạn thất bại',
      })
    }
  }

  // Tính số sách đang mượn của bạn đọc đang chọn từ danh sách phiếu gần đây (nếu có)
  const activeBorrowedCount = reader
    ? loans
        .filter((l) => l.readerCode === reader.readerCode)
        .flatMap((l) => l.items)
        .filter((i) => i.status === 'BORROWED' || i.status === 'OVERDUE').length
    : 0

  // Trải phẳng các bản sách trong phiếu mượn để hiển thị bảng gọn, hàng cao ~40px
  const flattenedRows = loans.flatMap((loan) =>
    loan.items.map((item) => ({ loan, item }))
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[#5B6472]">
          Quét mã vạch bằng máy quét hoặc nhập tay rồi nhấn Enter để thao tác liên tiếp.
        </p>
      </div>

      {message && (
        <div
          role="alert"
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
            className="text-[13px] font-semibold underline shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {/* Khối Mượn / Trả gộp 2 tab */}
      <section className="ui-card overflow-hidden">
        <div className="flex border-b border-[#D9DDE3] bg-[#F6F7F8]">
          <button
            type="button"
            onClick={() => setActiveTab('borrow')}
            className={`px-5 py-2.5 text-[14px] font-semibold border-b-2 transition-colors ${
              activeTab === 'borrow'
                ? 'border-[#007A55] bg-white text-[#007A55]'
                : 'border-transparent text-[#5B6472] hover:text-[#111827]'
            }`}
          >
            Cho mượn sách
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('return')}
            className={`px-5 py-2.5 text-[14px] font-semibold border-b-2 transition-colors ${
              activeTab === 'return'
                ? 'border-[#007A55] bg-white text-[#007A55]'
                : 'border-transparent text-[#5B6472] hover:text-[#111827]'
            }`}
          >
            Trả sách nhanh
          </button>
        </div>

        {activeTab === 'borrow' ? (
          <div className="p-4 space-y-3">
            <div className="grid lg:grid-cols-2 gap-3">
              {/* Tìm bạn đọc */}
              <form onSubmit={lookupReader} className="flex gap-2">
                <input
                  ref={readerCodeRef}
                  type="text"
                  autoFocus
                  value={readerCode}
                  onChange={(e) => setReaderCode(e.target.value)}
                  placeholder="Quét hoặc nhập mã bạn đọc (VD: HS001)"
                  className="ui-input flex-1"
                />
                <button
                  type="submit"
                  disabled={lookingUpReader}
                  className="ui-btn-secondary shrink-0"
                >
                  {lookingUpReader ? 'Đang tìm...' : 'Tìm thẻ'}
                </button>
              </form>

              {/* Quét mã vạch sách */}
              <form onSubmit={addBarcode} className="flex gap-2">
                <div className="relative flex-1">
                  <BarcodeIcon className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    ref={bookBarcodeRef}
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Quét mã vạch bản sách rồi nhấn Enter..."
                    className="ui-input w-full pl-9"
                  />
                </div>
                <button type="submit" className="ui-btn-secondary shrink-0">
                  Thêm sách
                </button>
              </form>
            </div>

            {/* Thông tin bạn đọc sau khi quét */}
            {reader && (
              <div className="rounded-[6px] bg-[#F6F7F8] border border-[#D9DDE3] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-semibold text-[#111827]">
                    {reader.fullName} ({reader.readerCode})
                  </span>
                  <span className="text-[#5B6472]">
                    {getReaderTypeLabel(reader.readerType)}
                    {reader.className ? ` • Lớp ${reader.className}` : ''}
                  </span>
                  <span className="text-[#5B6472]">
                    Đang mượn gần đây:{' '}
                    <strong className="text-[#111827]">
                      {activeBorrowedCount} cuốn
                    </strong>
                  </span>
                </div>
                <StatusBadge badge={getCardStatusBadge(reader.cardStatus)} />
              </div>
            )}

            {/* Danh sách sách chờ mượn */}
            {barcodes.length > 0 && (
              <div className="rounded-[6px] bg-[#F6F7F8] border border-[#D9DDE3] px-3 py-2 flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium text-[#5B6472]">
                  Chờ mượn ({barcodes.length}):
                </span>
                {barcodes.map((code) => (
                  <span
                    key={code}
                    className="inline-flex items-center gap-1.5 bg-white border border-[#D9DDE3] px-2.5 py-1 rounded-[6px] text-[13px] font-medium text-[#111827]"
                  >
                    {code}
                    <button
                      type="button"
                      onClick={() =>
                        setBarcodes((prev) => prev.filter((c) => c !== code))
                      }
                      className="text-[#DC2626] hover:text-[#991B1B] font-bold leading-none"
                      title="Xóa khỏi danh sách"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Ghi chú và nút xác nhận */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú phiếu mượn (không bắt buộc)"
                className="ui-input flex-1 min-w-[220px]"
              />
              <button
                type="button"
                disabled={!reader || barcodes.length === 0 || busy}
                onClick={submitLoan}
                className="ui-btn-primary shrink-0"
              >
                {busy
                  ? 'Đang xử lý...'
                  : `Xác nhận cho mượn (${barcodes.length} cuốn)`}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-4">
            <form
              onSubmit={handleReturnByBarcode}
              className="flex flex-wrap sm:flex-nowrap gap-2 max-w-2xl"
            >
              <div className="relative flex-1 min-w-[240px]">
                <BarcodeIcon className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  ref={returnBarcodeRef}
                  type="text"
                  value={returnBarcode}
                  onChange={(e) => setReturnBarcode(e.target.value)}
                  placeholder="Quét mã vạch sách cần trả rồi nhấn Enter..."
                  className="ui-input w-full pl-9"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="ui-btn-primary shrink-0"
              >
                {busy ? 'Đang trả...' : 'Xác nhận trả sách'}
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Bảng phiếu mượn gần đây — tối ưu hiển thị ngay trên màn 1366x768 */}
      <section className="ui-card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#D9DDE3] flex justify-between items-center">
          <h2 className="text-[14px] font-bold text-[#111827]">
            Phiếu mượn gần đây
          </h2>
          <button
            type="button"
            onClick={() => void loadLoans()}
            disabled={loadingLoans}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#007A55] hover:underline disabled:opacity-50"
          >
            <RefreshIcon className="w-3.5 h-3.5" />
            {loadingLoans ? 'Đang tải...' : 'Làm mới'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[14px] text-left">
            <thead className="bg-[#F6F7F8] text-[13px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
              <tr className="h-9">
                <th className="px-4">Mã phiếu</th>
                <th className="px-4">Bạn đọc</th>
                <th className="px-4">Đầu sách & Mã vạch</th>
                <th className="px-4">Hạn trả</th>
                <th className="px-4">Trạng thái</th>
                <th className="px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {loadingLoans && flattenedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-[#5B6472]"
                  >
                    Đang tải danh sách phiếu mượn...
                  </td>
                </tr>
              ) : flattenedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-[#5B6472]"
                  >
                    Chưa có phiếu mượn nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                flattenedRows.map(({ loan, item }) => {
                  const isOverdue = item.status === 'OVERDUE'
                  return (
                    <tr
                      key={item.id}
                      className={`h-10 transition-colors ${
                        isOverdue
                          ? 'bg-[#FEF2F2]/70 hover:bg-[#FEF2F2]'
                          : 'hover:bg-[#F6F7F8]'
                      }`}
                    >
                      <td className="px-4 py-1.5 font-semibold text-[#111827] whitespace-nowrap">
                        {loan.loanCode}
                      </td>
                      <td className="px-4 py-1.5 whitespace-nowrap">
                        <span className="font-medium text-[#111827]">
                          {loan.readerName}
                        </span>{' '}
                        <span className="text-[#5B6472]">
                          ({loan.readerCode})
                        </span>
                      </td>
                      <td className="px-4 py-1.5">
                        <span className="font-medium text-[#111827]">
                          {item.bookTitle}
                        </span>{' '}
                        <span className="text-[#5B6472]">({item.barcode})</span>
                      </td>
                      <td
                        className={`px-4 py-1.5 whitespace-nowrap tabular-nums ${
                          isOverdue
                            ? 'text-[#DC2626] font-semibold'
                            : 'text-[#5B6472]'
                        }`}
                      >
                        {item.dueDate}
                      </td>
                      <td className="px-4 py-1.5">
                        <StatusBadge
                          badge={getLoanItemStatusBadge(item.status)}
                        />
                      </td>
                      <td className="px-4 py-1.5 text-right whitespace-nowrap space-x-2">
                        {(item.status === 'BORROWED' ||
                          item.status === 'OVERDUE') && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void handleRenewItem(loan.id, item.id)
                              }
                              className="text-[13px] font-medium text-[#007A55] hover:underline"
                            >
                              Gia hạn
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleReturnItem(loan.id, item.id)
                              }
                              className="h-7 px-2.5 rounded-[6px] bg-[#007A55] hover:bg-[#006345] text-white text-[12px] font-semibold transition-colors"
                            >
                              Trả
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
