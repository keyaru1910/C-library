import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { BarcodeIcon, RefreshIcon, SearchIcon } from '../components/Icons'
import { StatusBadge } from '../components/StatusBadge'
import type {
  BookCopy,
  CatalogBook,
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

type DeskTab = 'requests' | 'borrow' | 'return'

function getDefaultDueDate(days = 14): string {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

export function CirculationDeskPage() {
  const [activeTab, setActiveTab] = useState<DeskTab>('requests')

  const [readerCode, setReaderCode] = useState('')
  const [reader, setReader] = useState<Reader | null>(null)
  const [lookingUpReader, setLookingUpReader] = useState(false)
  const [readerSuggestions, setReaderSuggestions] = useState<Reader[]>([])
  const [showReaderDropdown, setShowReaderDropdown] = useState(false)

  const [barcodeInput, setBarcodeInput] = useState('')
  const [barcodes, setBarcodes] = useState<string[]>([])
  const [bookTitleByBarcode, setBookTitleByBarcode] = useState<Record<string, string>>({})
  const [bookSuggestions, setBookSuggestions] = useState<CatalogBook[]>([])
  const [showBookDropdown, setShowBookDropdown] = useState(false)
  const [borrowDueDate, setBorrowDueDate] = useState(() => getDefaultDueDate(14))
  const [note, setNote] = useState('')

  const [returnBarcode, setReturnBarcode] = useState('')
  const [activeReturnItems, setActiveReturnItems] = useState<LoanItem[]>([])
  const [loadingActiveReturn, setLoadingActiveReturn] = useState(false)
  const [loans, setLoans] = useState<Loan[]>([])
  const [pendingRequests, setPendingRequests] = useState<LoanItem[]>([])
  const [dueDatesByItemId, setDueDatesByItemId] = useState<Record<number, string>>({})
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
      const [data, requests] = await Promise.all([
        api<PageResponse<Loan>>('/circulation/loans?size=15'),
        api<LoanItem[]>('/circulation/requests'),
      ])
      setLoans(data.content)
      setPendingRequests(requests)
      setDueDatesByItemId((prev) => {
        const next = { ...prev }
        for (const req of requests) {
          if (req.status === 'PENDING_BORROW' && !next[req.id]) {
            next[req.id] = getDefaultDueDate(14)
          }
        }
        return next
      })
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

  // Gợi ý tìm bạn đọc theo tên / mã bạn đọc (Autocomplete)
  useEffect(() => {
    if (activeTab !== 'borrow') return
    const q = readerCode.trim()
    if (!q || (reader && reader.readerCode === q)) {
      setReaderSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      api<PageResponse<Reader>>(
        `/readers?keyword=${encodeURIComponent(q)}&size=6`
      )
        .then((res) => {
          setReaderSuggestions(res.content)
          setShowReaderDropdown(true)
        })
        .catch(() => setReaderSuggestions([]))
    }, 250)
    return () => clearTimeout(timer)
  }, [readerCode, activeTab, reader])

  // Gợi ý tìm đầu sách theo tên sách / ISBN (Autocomplete)
  useEffect(() => {
    if (activeTab !== 'borrow') return
    const q = barcodeInput.trim()
    if (!q) {
      setBookSuggestions([])
      return
    }
    const timer = setTimeout(() => {
      api<PageResponse<CatalogBook>>(
        `/catalog/books?keyword=${encodeURIComponent(q)}&size=6`
      )
        .then((res) => {
          setBookSuggestions(res.content)
          setShowBookDropdown(true)
        })
        .catch(() => setBookSuggestions([]))
    }, 250)
    return () => clearTimeout(timer)
  }, [barcodeInput, activeTab])

  // Tìm kiếm sách đang mượn theo tên sách / bạn đọc / mã vạch ở tab Trả sách nhanh
  useEffect(() => {
    if (activeTab !== 'return') return
    const timer = setTimeout(() => {
      setLoadingActiveReturn(true)
      api<LoanItem[]>(
        `/circulation/active-items?keyword=${encodeURIComponent(returnBarcode.trim())}`
      )
        .then((items) => setActiveReturnItems(items))
        .catch(() => setActiveReturnItems([]))
        .finally(() => setLoadingActiveReturn(false))
    }, 250)
    return () => clearTimeout(timer)
  }, [returnBarcode, activeTab, loans])

  // Tự động đặt con trỏ vào ô quét phù hợp khi chuyển tab
  useEffect(() => {
    if (activeTab === 'borrow') {
      if (reader) {
        bookBarcodeRef.current?.focus()
      } else {
        readerCodeRef.current?.focus()
      }
    } else if (activeTab === 'return') {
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
      setShowReaderDropdown(false)
      bookBarcodeRef.current?.focus()
    } catch {
      // Nếu không khớp đúng mã thẻ, thử tìm theo tên bạn đọc
      try {
        const res = await api<PageResponse<Reader>>(
          `/readers?keyword=${encodeURIComponent(code)}&size=6`
        )
        if (res.content.length === 1) {
          const found = res.content[0]
          setReader(found)
          setReaderCode(found.readerCode)
          setShowReaderDropdown(false)
          bookBarcodeRef.current?.focus()
        } else if (res.content.length > 1) {
          setReaderSuggestions(res.content)
          setShowReaderDropdown(true)
        } else {
          setReader(null)
          setMessage({
            type: 'err',
            text: `Không tìm thấy bạn đọc phù hợp với "${code}"`,
          })
          readerCodeRef.current?.focus()
        }
      } catch (err) {
        setReader(null)
        setMessage({
          type: 'err',
          text:
            err instanceof Error
              ? err.message
              : `Không tìm thấy bạn đọc "${code}"`,
        })
        readerCodeRef.current?.focus()
      }
    } finally {
      setLookingUpReader(false)
    }
  }

  const handleSelectReader = (selected: Reader) => {
    setReader(selected)
    setReaderCode(selected.readerCode)
    setShowReaderDropdown(false)
    setMessage(null)
    bookBarcodeRef.current?.focus()
  }

  const handleSelectBook = async (book: CatalogBook) => {
    setShowBookDropdown(false)
    setMessage(null)
    if (book.availableCopies <= 0) {
      setMessage({
        type: 'err',
        text: `Đầu sách "${book.title}" hiện không còn bản sẵn sàng`,
      })
      return
    }
    try {
      const copiesPage = await api<PageResponse<BookCopy>>(
        `/copies?bookId=${book.id}&status=AVAILABLE&size=20`
      )
      const availableCopy = copiesPage.content.find(
        (c) => !barcodes.includes(c.barcode)
      )
      if (!availableCopy) {
        setMessage({
          type: 'err',
          text: `Tất cả bản sẵn sàng của "${book.title}" đã có trong danh sách chờ mượn`,
        })
        return
      }
      setBarcodes((prev) => [...prev, availableCopy.barcode])
      setBookTitleByBarcode((prev) => ({
        ...prev,
        [availableCopy.barcode]: book.title,
      }))
      setBarcodeInput('')
      bookBarcodeRef.current?.focus()
    } catch (err) {
      setMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không lấy được bản sách sẵn sàng',
      })
    }
  }

  const addBarcode = (e: FormEvent) => {
    e.preventDefault()
    const code = barcodeInput.trim()
    if (!code) {
      bookBarcodeRef.current?.focus()
      return
    }
    // Nếu có gợi ý đầu sách mà người dùng gõ tên sách chứ không phải mã vạch, ưu tiên chọn gợi ý đầu tiên
    const exactCopyLike = /^[A-Za-z0-9\-_]+$/.test(code)
    if (!exactCopyLike && bookSuggestions.length > 0) {
      void handleSelectBook(bookSuggestions[0])
      return
    }
    if (!barcodes.includes(code)) {
      setBarcodes((prev) => [...prev, code])
    }
    setBarcodeInput('')
    setShowBookDropdown(false)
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
          dueDate: borrowDueDate || null,
          note: note.trim() || null,
        }),
      })
      setMessage({
        type: 'ok',
        text: `Đã lập phiếu mượn ${created.loanCode} (${created.items.length} cuốn) cho ${created.readerName}`,
      })
      setBarcodes([])
      setBookTitleByBarcode({})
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

  const handleApproveBorrow = async (item: LoanItem) => {
    const dueDate = dueDatesByItemId[item.id] || getDefaultDueDate(14)
    setMessage(null)
    try {
      const updated = await api<LoanItem>(
        `/circulation/loans/${item.loanId}/items/${item.id}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({ dueDate }),
        }
      )
      setMessage({
        type: 'ok',
        text: `Đã xác nhận cho mượn "${updated.bookTitle}" (${updated.barcode}), hạn trả ${updated.dueDate}`,
      })
      await loadLoans()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xác nhận cho mượn thất bại',
      })
    }
  }

  const handleRejectBorrow = async (item: LoanItem) => {
    setMessage(null)
    try {
      await api<LoanItem>(
        `/circulation/loans/${item.loanId}/items/${item.id}/reject`,
        { method: 'POST' }
      )
      setMessage({
        type: 'ok',
        text: `Đã từ chối yêu cầu mượn "${item.bookTitle}"`,
      })
      await loadLoans()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Từ chối yêu cầu thất bại',
      })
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

      {/* Khối Mượn / Trả gộp 3 tab */}
      <section className="ui-card overflow-hidden">
        <div className="flex flex-wrap border-b border-[#D9DDE3] bg-[#F6F7F8]">
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-5 py-2.5 text-[14px] font-semibold border-b-2 transition-colors inline-flex items-center gap-2 ${
              activeTab === 'requests'
                ? 'border-[#007A55] bg-white text-[#007A55]'
                : 'border-transparent text-[#5B6472] hover:text-[#111827]'
            }`}
          >
            <span>Yêu cầu chờ duyệt</span>
            {pendingRequests.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                {pendingRequests.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('borrow')}
            className={`px-5 py-2.5 text-[14px] font-semibold border-b-2 transition-colors ${
              activeTab === 'borrow'
                ? 'border-[#007A55] bg-white text-[#007A55]'
                : 'border-transparent text-[#5B6472] hover:text-[#111827]'
            }`}
          >
            Cho mượn tại quầy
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

        {activeTab === 'requests' ? (
          <div className="p-4">
            {pendingRequests.length === 0 ? (
              <div className="py-6 text-center text-[13px] text-[#5B6472]">
                Hiện không có yêu cầu mượn hoặc yêu cầu trả nào đang chờ xác nhận.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px] text-left">
                  <thead className="bg-[#F6F7F8] text-[12px] font-semibold text-[#5B6472] border-b border-[#D9DDE3]">
                    <tr className="h-9">
                      <th className="px-3">Mã phiếu</th>
                      <th className="px-3">Bạn đọc</th>
                      <th className="px-3">Đầu sách & Mã vạch</th>
                      <th className="px-3">Loại yêu cầu</th>
                      <th className="px-3">Thời gian trả</th>
                      <th className="px-3 text-right">Xác nhận</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D9DDE3]">
                    {pendingRequests.map((req) => (
                      <tr key={req.id} className="hover:bg-[#F6F7F8]">
                        <td className="px-3 py-2 font-semibold text-[#111827] whitespace-nowrap">
                          {req.loanCode}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span className="font-medium text-[#111827]">
                            {req.readerName ?? 'Bạn đọc'}
                          </span>{' '}
                          <span className="text-[#5B6472]">
                            ({req.readerCode ?? ''})
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-medium text-[#111827]">
                            {req.bookTitle}
                          </span>{' '}
                          <span className="text-[#5B6472]">({req.barcode})</span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <StatusBadge badge={getLoanItemStatusBadge(req.status)} />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {req.status === 'PENDING_BORROW' ? (
                            <input
                              type="date"
                              min={new Date().toISOString().slice(0, 10)}
                              value={dueDatesByItemId[req.id] ?? getDefaultDueDate(14)}
                              onChange={(e) =>
                                setDueDatesByItemId((prev) => ({
                                  ...prev,
                                  [req.id]: e.target.value,
                                }))
                              }
                              className="ui-input h-8 px-2 text-[13px]"
                            />
                          ) : (
                            <span className="text-[#5B6472] tabular-nums">
                              Hạn: {req.dueDate ?? '—'}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap space-x-2">
                          {req.status === 'PENDING_BORROW' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleApproveBorrow(req)}
                                className="h-7 px-2.5 rounded-[6px] bg-[#007A55] hover:bg-[#006345] text-white text-[12px] font-semibold transition-colors"
                              >
                                Xác nhận cho mượn
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRejectBorrow(req)}
                                className="h-7 px-2.5 rounded-[6px] border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] hover:bg-[#FEE2E2] text-[12px] font-semibold transition-colors"
                              >
                                Từ chối
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleReturnItem(req.loanId, req.id)}
                              className="h-7 px-2.5 rounded-[6px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-semibold transition-colors"
                            >
                              Xác nhận đã trả
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === 'borrow' ? (
          <div className="p-4 space-y-3">
            <div className="grid lg:grid-cols-2 gap-3">
              {/* Tìm bạn đọc (gõ tên hoặc mã thẻ) */}
              <div className="relative">
                <form onSubmit={lookupReader} className="flex gap-2">
                  <div className="relative flex-1">
                    <SearchIcon className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      ref={readerCodeRef}
                      type="text"
                      autoFocus
                      value={readerCode}
                      onFocus={() => {
                        if (readerSuggestions.length > 0) {
                          setShowReaderDropdown(true)
                        }
                      }}
                      onChange={(e) => {
                        setReaderCode(e.target.value)
                        if (reader && e.target.value.trim() !== reader.readerCode) {
                          setReader(null)
                        }
                      }}
                      placeholder="Nhập tên bạn đọc hoặc mã thẻ (VD: An, BD-00002)..."
                      className="ui-input w-full pl-9"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={lookingUpReader}
                    className="ui-btn-secondary shrink-0"
                  >
                    {lookingUpReader ? 'Đang tìm...' : 'Tìm'}
                  </button>
                </form>

                {showReaderDropdown && readerSuggestions.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#D9DDE3] rounded-[6px] shadow-lg max-h-56 overflow-y-auto divide-y divide-[#E5E7EB]">
                    {readerSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectReader(item)}
                        className="w-full px-3 py-2 text-left hover:bg-[#F6F7F8] flex items-center justify-between gap-2 text-[13px]"
                      >
                        <div>
                          <div className="font-semibold text-[#111827]">
                            {item.fullName}{' '}
                            <span className="font-normal text-[#5B6472]">
                              ({item.readerCode})
                            </span>
                          </div>
                          <div className="text-[12px] text-[#5B6472]">
                            {getReaderTypeLabel(item.readerType)}
                            {item.className ? ` • Lớp ${item.className}` : ''}
                          </div>
                        </div>
                        <StatusBadge
                          badge={getCardStatusBadge(item.cardStatus)}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Tìm sách theo tên hoặc quét mã vạch */}
              <div className="relative">
                <form onSubmit={addBarcode} className="flex gap-2">
                  <div className="relative flex-1">
                    <SearchIcon className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      ref={bookBarcodeRef}
                      type="text"
                      value={barcodeInput}
                      onFocus={() => {
                        if (bookSuggestions.length > 0) {
                          setShowBookDropdown(true)
                        }
                      }}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      placeholder="Nhập tên sách, ISBN hoặc quét mã vạch..."
                      className="ui-input w-full pl-9"
                    />
                  </div>
                  <button type="submit" className="ui-btn-secondary shrink-0">
                    Thêm sách
                  </button>
                </form>

                {showBookDropdown && bookSuggestions.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-[#D9DDE3] rounded-[6px] shadow-lg max-h-64 overflow-y-auto divide-y divide-[#E5E7EB]">
                    {bookSuggestions.map((book) => (
                      <button
                        key={book.id}
                        type="button"
                        onClick={() => void handleSelectBook(book)}
                        disabled={book.availableCopies <= 0}
                        className="w-full px-3 py-2 text-left hover:bg-[#F6F7F8] disabled:opacity-50 flex items-center justify-between gap-3 text-[13px]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#111827] truncate">
                            {book.title}
                          </div>
                          <div className="text-[12px] text-[#5B6472] truncate">
                            {book.authors.length > 0
                              ? book.authors.map((a) => a.name).join(', ')
                              : 'Chưa rõ tác giả'}
                            {book.isbn ? ` • ISBN: ${book.isbn}` : ''}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[12px] font-semibold px-2 py-0.5 rounded-full ${
                            book.availableCopies > 0
                              ? 'bg-[#EBF5F1] text-[#007A55]'
                              : 'bg-[#FEF2F2] text-[#DC2626]'
                          }`}
                        >
                          Còn {book.availableCopies}/{book.totalCopies}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Thông tin bạn đọc sau khi chọn */}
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
                    <span>
                      {bookTitleByBarcode[code]
                        ? `${bookTitleByBarcode[code]} (${code})`
                        : code}
                    </span>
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

            {/* Hạn trả, ghi chú và nút xác nhận */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <label className="text-[13px] font-medium text-[#5B6472] whitespace-nowrap">
                  Hạn trả:
                </label>
                <input
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={borrowDueDate}
                  onChange={(e) => setBorrowDueDate(e.target.value)}
                  className="ui-input h-9 px-2.5 text-[13px]"
                />
              </div>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú phiếu mượn (không bắt buộc)"
                className="ui-input flex-1 min-w-[200px]"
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
          <div className="p-4 space-y-3">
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
                  placeholder="Nhập tên sách, tên bạn đọc, mã phiếu hoặc quét mã vạch..."
                  className="ui-input w-full pl-9"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="ui-btn-primary shrink-0"
              >
                {busy ? 'Đang trả...' : 'Trả theo mã vạch'}
              </button>
            </form>

            {/* Danh sách sách đang mượn khớp từ khóa để bấm Trả trực tiếp */}
            <div className="border border-[#D9DDE3] rounded-[6px] overflow-hidden">
              <div className="bg-[#F6F7F8] px-3 py-2 text-[12px] font-semibold text-[#5B6472] border-b border-[#D9DDE3] flex justify-between items-center">
                <span>
                  Sách đang mượn ({activeReturnItems.length})
                  {loadingActiveReturn ? ' • Đang tìm...' : ''}
                </span>
                <span className="font-normal">
                  Bấm &quot;Trả&quot; trực tiếp không cần quét mã
                </span>
              </div>
              {activeReturnItems.length === 0 ? (
                <div className="px-3 py-5 text-center text-[13px] text-[#5B6472]">
                  Không có cuốn sách nào đang mượn khớp với từ khóa.
                </div>
              ) : (
                <div className="divide-y divide-[#D9DDE3] max-h-64 overflow-y-auto">
                  {activeReturnItems.map((item) => (
                    <div
                      key={item.id}
                      className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[13px] hover:bg-[#F6F7F8]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#111827]">
                          {item.bookTitle}{' '}
                          <span className="font-normal text-[#5B6472]">
                            ({item.barcode})
                          </span>
                        </div>
                        <div className="text-[12px] text-[#5B6472]">
                          {item.readerName ?? 'Bạn đọc'} ({item.readerCode ?? ''}) • Phiếu{' '}
                          {item.loanCode} • Hạn trả: {item.dueDate ?? '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge badge={getLoanItemStatusBadge(item.status)} />
                        <button
                          type="button"
                          onClick={() =>
                            void handleReturnItem(item.loanId, item.id)
                          }
                          className="h-7 px-3 rounded-[6px] bg-[#007A55] hover:bg-[#006345] text-white text-[12px] font-semibold transition-colors"
                        >
                          Xác nhận trả
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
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
                        {item.dueDate ?? 'Chờ duyệt'}
                      </td>
                      <td className="px-4 py-1.5">
                        <StatusBadge
                          badge={getLoanItemStatusBadge(item.status)}
                        />
                      </td>
                      <td className="px-4 py-1.5 text-right whitespace-nowrap space-x-2">
                        {item.status === 'RETURN_REQUESTED' && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleReturnItem(loan.id, item.id)
                            }
                            className="h-7 px-2.5 rounded-[6px] bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-[12px] font-semibold transition-colors"
                          >
                            Xác nhận đã trả
                          </button>
                        )}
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
