import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { BarcodeCameraScanner } from '../components/BarcodeCameraScanner'
import { BookLabelCard } from '../components/BookLabelCard'
import { BarcodeIcon, RefreshIcon } from '../components/Icons'
import { StatusBadge } from '../components/StatusBadge'
import type {
  AuditItemMatchStatus,
  BookCopy,
  CatalogBook,
  CategoryDto,
  CopyStatus,
  InventoryAudit,
  IsbnLookupResponse,
  Loan,
  LoanItem,
  Reader,
} from '../types/library'
import {
  getCardStatusBadge,
  getCopyStatusBadge,
  getLoanItemStatusBadge,
  getReaderTypeLabel,
} from '../utils/labels'

type ScannerMode = 'return' | 'borrow' | 'inspect' | 'isbn' | 'audit'

interface ScanHistoryEntry {
  id: string
  time: string
  code: string
  ok: boolean
  summary: string
  detail?: string
}

const COPY_STATUS_ACTIONS: { value: CopyStatus; label: string }[] = [
  { value: 'AVAILABLE', label: 'Sẵn sàng' },
  { value: 'DAMAGED', label: 'Hư hỏng' },
  { value: 'LOST', label: 'Bị mất' },
  { value: 'RETIRED', label: 'Ngừng lưu hành' },
]

/**
 * Trang Quét sách chuyên dụng (Mobile-first) cho Thủ thư:
 * hỗ trợ Trả nhanh, Mượn nhanh và Tra cứu/Cập nhật tình trạng bản sao.
 */
export function ScannerDeskPage() {
  const [mode, setMode] = useState<ScannerMode>('return')
  const [manualCode, setManualCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  // Trạng thái cho chế độ Mượn nhanh
  const [activeReader, setActiveReader] = useState<Reader | null>(null)
  const [borrowCopies, setBorrowCopies] = useState<BookCopy[]>([])
  const [borrowNote, setBorrowNote] = useState('')

  // Trạng thái cho chế độ Tra cứu bản sao
  const [inspectedCopy, setInspectedCopy] = useState<BookCopy | null>(null)

  // Trạng thái cho chế độ Nhập kho ISBN
  const [isbnLookup, setIsbnLookup] = useState<IsbnLookupResponse | null>(null)
  const [categories, setCategories] = useState<CategoryDto[]>([])
  const [newTitle, setNewTitle] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newPublishYear, setNewPublishYear] = useState('')
  const [newShelfLocation, setNewShelfLocation] = useState('')
  const [newCategoryId, setNewCategoryId] = useState('')
  const [newCopyBarcode, setNewCopyBarcode] = useState('')
  const [createdCopyLabel, setCreatedCopyLabel] = useState<BookCopy | null>(
    null
  )

  // Trạng thái cho chế độ Kiểm kê kho
  const [auditList, setAuditList] = useState<InventoryAudit[]>([])
  const [activeAudit, setActiveAudit] = useState<InventoryAudit | null>(null)
  const [auditShelfInput, setAuditShelfInput] = useState('')
  const [auditFilter, setAuditFilter] =
    useState<AuditItemMatchStatus>('MISSING')

  // Lịch sử quét trong phiên hiện tại
  const [history, setHistory] = useState<ScanHistoryEntry[]>([])
  const manualInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    api<CategoryDto[]>('/catalog/categories')
      .then((list) => setCategories(list))
      .catch(() => {})
    api<InventoryAudit[]>('/inventory-audits')
      .then((list) => setAuditList(list))
      .catch(() => {})
  }, [])

  const generateCopyBarcode = (isbn: string) => {
    const suffix = String(Date.now()).slice(-5)
    const shortIsbn = isbn.slice(-4) || 'BOOK'
    return `BC-${shortIsbn}-${suffix}`
  }

  const pushHistory = (
    code: string,
    ok: boolean,
    summary: string,
    detail?: string
  ) => {
    const entry: ScanHistoryEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      time: new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      code,
      ok,
      summary,
      detail,
    }
    setHistory((prev) => [entry, ...prev].slice(0, 25))
  }

  const handleReturnScan = async (barcode: string) => {
    const returned = await api<LoanItem>('/circulation/return-by-barcode', {
      method: 'POST',
      body: JSON.stringify({ barcode }),
    })
    const statusLabel = getLoanItemStatusBadge(returned.status).label
    const text = `Đã trả "${returned.bookTitle}" (${returned.barcode}) — Phiếu ${returned.loanCode}`
    setFeedback({ type: 'ok', text })
    pushHistory(barcode, true, text, `Trạng thái: ${statusLabel}`)
  }

  const handleBorrowScan = async (code: string) => {
    // Nếu chưa chọn bạn đọc, ưu tiên tra cứu mã thẻ bạn đọc trước
    if (!activeReader) {
      const foundReader = await api<Reader>(
        `/readers/code/${encodeURIComponent(code)}`
      )
      setActiveReader(foundReader)
      const text = `Đã nhận thẻ bạn đọc: ${foundReader.fullName} (${foundReader.readerCode})`
      setFeedback({ type: 'ok', text })
      pushHistory(code, true, text)
      return
    }

    // Nếu đã có bạn đọc, kiểm tra xem có trùng mã bản sao trong giỏ không
    if (borrowCopies.some((item) => item.barcode === code)) {
      const text = `Mã ${code} đã có trong danh sách chờ mượn`
      setFeedback({ type: 'err', text })
      return
    }

    // Tra cứu bản sao theo barcode (hoặc cho phép đổi bạn đọc nếu quét đúng mã thẻ khác)
    try {
      const copy = await api<BookCopy>(
        `/copies/barcode/${encodeURIComponent(code)}`
      )
      if (copy.status !== 'AVAILABLE') {
        const badge = getCopyStatusBadge(copy.status).label
        const text = `Bản sao ${copy.barcode} ("${copy.bookTitle}") hiện ở trạng thái "${badge}", không thể cho mượn`
        setFeedback({ type: 'err', text })
        pushHistory(code, false, text)
        return
      }
      setBorrowCopies((prev) => [...prev, copy])
      const text = `Đã thêm "${copy.bookTitle}" (${copy.barcode}) vào danh sách mượn`
      setFeedback({ type: 'ok', text })
      pushHistory(code, true, text)
    } catch (copyErr) {
      // Nếu không phải mã sách, thử kiểm tra xem có phải mã thẻ bạn đọc mới không
      try {
        const anotherReader = await api<Reader>(
          `/readers/code/${encodeURIComponent(code)}`
        )
        setActiveReader(anotherReader)
        setBorrowCopies([])
        const text = `Đã chuyển sang bạn đọc: ${anotherReader.fullName} (${anotherReader.readerCode})`
        setFeedback({ type: 'ok', text })
        pushHistory(code, true, text)
      } catch {
        throw copyErr
      }
    }
  }

  const handleInspectScan = async (barcode: string) => {
    const copy = await api<BookCopy>(
      `/copies/barcode/${encodeURIComponent(barcode)}`
    )
    setInspectedCopy(copy)
    const badge = getCopyStatusBadge(copy.status).label
    const text = `Tìm thấy "${copy.bookTitle}" (${copy.barcode}) — ${badge}`
    setFeedback({ type: 'ok', text })
    pushHistory(barcode, true, text)
  }

  const handleIsbnScan = async (rawIsbn: string) => {
    const result = await api<IsbnLookupResponse>(
      `/catalog/isbn/${encodeURIComponent(rawIsbn)}`
    )
    setIsbnLookup(result)
    setCreatedCopyLabel(null)
    setNewCopyBarcode(generateCopyBarcode(result.isbn))

    if (result.existsInCatalog && result.existingBook) {
      const text = `Đã có trong kho: "${result.existingBook.title}" (ISBN ${result.isbn})`
      setFeedback({ type: 'ok', text })
      pushHistory(result.isbn, true, text)
    } else {
      setNewTitle(result.suggestedTitle ?? '')
      setNewDescription(result.suggestedDescription ?? '')
      setNewPublishYear(
        result.suggestedPublishYear ? String(result.suggestedPublishYear) : ''
      )
      setNewShelfLocation('')
      setNewCategoryId('')

      const sourceNote =
        result.source === 'OPEN_LIBRARY'
          ? 'Open Library'
          : result.source === 'GOOGLE_BOOKS'
            ? 'Google Books'
            : 'chưa có dữ liệu tự động'
      const text = result.suggestedTitle
        ? `Gợi ý từ ${sourceNote}: "${result.suggestedTitle}"`
        : `Chưa có đầu sách với ISBN ${result.isbn} (${sourceNote}) — vui lòng nhập thông tin`
      setFeedback({ type: 'ok', text })
      pushHistory(result.isbn, true, text)
    }
  }

  const handleAuditScan = async (barcode: string) => {
    if (!activeAudit) {
      throw new Error(
        'Vui lòng tạo hoặc chọn một phiên kiểm kê bên dưới trước khi quét'
      )
    }
    const updated = await api<InventoryAudit>(
      `/inventory-audits/${activeAudit.id}/scan`,
      {
        method: 'POST',
        body: JSON.stringify({ barcode }),
      }
    )
    setActiveAudit(updated)
    const scannedItem = updated.items.find((i) => i.barcode === barcode)
    const statusText =
      scannedItem?.matchStatus === 'MATCHED'
        ? 'Khớp kệ'
        : scannedItem?.matchStatus === 'UNEXPECTED'
          ? `Dư / Sai kệ (${scannedItem.note ?? ''})`
          : 'Đã ghi nhận'
    const text = `Kiểm kê ${barcode}: ${statusText}`
    setFeedback({
      type: scannedItem?.matchStatus === 'UNEXPECTED' ? 'err' : 'ok',
      text,
    })
    pushHistory(barcode, scannedItem?.matchStatus !== 'UNEXPECTED', text)
  }

  const processScannedCode = async (rawCode: string) => {
    const code = rawCode.trim()
    if (!code || busy) return

    setBusy(true)
    setFeedback(null)
    try {
      if (mode === 'return') {
        await handleReturnScan(code)
      } else if (mode === 'borrow') {
        await handleBorrowScan(code)
      } else if (mode === 'inspect') {
        await handleInspectScan(code)
      } else if (mode === 'isbn') {
        await handleIsbnScan(code)
      } else {
        await handleAuditScan(code)
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không xử lý được mã vừa quét'
      setFeedback({ type: 'err', text: `${code}: ${msg}` })
      pushHistory(code, false, msg)
    } finally {
      setBusy(false)
      manualInputRef.current?.focus()
    }
  }

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!manualCode.trim()) return
    const code = manualCode.trim()
    setManualCode('')
    void processScannedCode(code)
  }

  const handleConfirmBorrow = async () => {
    if (!activeReader || borrowCopies.length === 0 || busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const created = await api<Loan>('/circulation/loans', {
        method: 'POST',
        body: JSON.stringify({
          readerCode: activeReader.readerCode,
          barcodes: borrowCopies.map((c) => c.barcode),
          note: borrowNote.trim() || undefined,
        }),
      })
      const text = `Tạo phiếu mượn ${created.loanCode} thành công (${created.items.length} cuốn cho ${created.readerName})`
      setFeedback({ type: 'ok', text })
      pushHistory(created.loanCode, true, text)
      setBorrowCopies([])
      setBorrowNote('')
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không tạo được phiếu mượn'
      setFeedback({ type: 'err', text: msg })
    } finally {
      setBusy(false)
    }
  }

  const handleQuickUpdateStatus = async (status: CopyStatus) => {
    if (!inspectedCopy || busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await api<BookCopy>(
        `/copies/${inspectedCopy.id}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            conditionNote: inspectedCopy.conditionNote ?? undefined,
          }),
        }
      )
      setInspectedCopy(updated)
      const label = getCopyStatusBadge(updated.status).label
      const text = `Đã cập nhật ${updated.barcode} sang trạng thái "${label}"`
      setFeedback({ type: 'ok', text })
      pushHistory(updated.barcode, true, text)
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Cập nhật trạng thái thất bại'
      setFeedback({ type: 'err', text: msg })
    } finally {
      setBusy(false)
    }
  }

  const handleCreateCopyForExistingBook = async (e: FormEvent) => {
    e.preventDefault()
    if (!isbnLookup?.existingBook || !newCopyBarcode.trim() || busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const created = await api<BookCopy>('/copies', {
        method: 'POST',
        body: JSON.stringify({
          bookId: isbnLookup.existingBook.id,
          barcode: newCopyBarcode.trim(),
        }),
      })
      setCreatedCopyLabel(created)
      setNewCopyBarcode(generateCopyBarcode(isbnLookup.isbn))
      const text = `Đã thêm bản sao ${created.barcode} cho "${created.bookTitle}"`
      setFeedback({ type: 'ok', text })
      pushHistory(created.barcode, true, text)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể thêm bản sao'
      setFeedback({ type: 'err', text: msg })
    } finally {
      setBusy(false)
    }
  }

  const handleCreateBookAndCopy = async (e: FormEvent) => {
    e.preventDefault()
    if (!isbnLookup || !newTitle.trim() || !newCopyBarcode.trim() || busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const createdBook = await api<CatalogBook>('/catalog/books', {
        method: 'POST',
        body: JSON.stringify({
          isbn: isbnLookup.isbn,
          title: newTitle.trim(),
          description: newDescription.trim() || null,
          categoryId: newCategoryId ? Number(newCategoryId) : null,
          publishYear: newPublishYear ? Number(newPublishYear) : null,
          shelfLocation: newShelfLocation.trim() || null,
          authorIds: [],
          archived: false,
        }),
      })

      const createdCopy = await api<BookCopy>('/copies', {
        method: 'POST',
        body: JSON.stringify({
          bookId: createdBook.id,
          barcode: newCopyBarcode.trim(),
        }),
      })

      setCreatedCopyLabel(createdCopy)
      setIsbnLookup({
        ...isbnLookup,
        existsInCatalog: true,
        existingBook: createdBook,
      })
      setNewCopyBarcode(generateCopyBarcode(isbnLookup.isbn))
      const text = `Đã tạo đầu sách "${createdBook.title}" và bản sao ${createdCopy.barcode}`
      setFeedback({ type: 'ok', text })
      pushHistory(createdCopy.barcode, true, text)
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể tạo đầu sách mới'
      setFeedback({ type: 'err', text: msg })
    } finally {
      setBusy(false)
    }
  }

  const handleStartAudit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const created = await api<InventoryAudit>('/inventory-audits', {
        method: 'POST',
        body: JSON.stringify({
          shelfLocation: auditShelfInput.trim() || null,
        }),
      })
      setActiveAudit(created)
      setAuditList((prev) => [created, ...prev])
      setAuditShelfInput('')
      setFeedback({
        type: 'ok',
        text: `Đã mở phiên kiểm kê ${created.auditCode} (${created.summary.totalExpected} bản sao dự kiến)`,
      })
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể tạo phiên kiểm kê'
      setFeedback({ type: 'err', text: msg })
    } finally {
      setBusy(false)
    }
  }

  const handleCompleteAudit = async () => {
    if (!activeAudit || busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const completed = await api<InventoryAudit>(
        `/inventory-audits/${activeAudit.id}/complete`,
        { method: 'POST' }
      )
      setActiveAudit(completed)
      setAuditList((prev) =>
        prev.map((a) => (a.id === completed.id ? completed : a))
      )
      setFeedback({
        type: 'ok',
        text: `Đã chốt phiên kiểm kê ${completed.auditCode}`,
      })
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không thể chốt phiên kiểm kê'
      setFeedback({ type: 'err', text: msg })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Thanh chọn chế độ quét */}
      <div className="bg-white border border-[#D9DDE3] rounded-xl p-2 grid grid-cols-2 sm:grid-cols-5 gap-2">
        {(
          [
            { id: 'return', label: 'Trả nhanh' },
            { id: 'borrow', label: 'Mượn nhanh' },
            { id: 'inspect', label: 'Tra cứu sách' },
            { id: 'isbn', label: 'Nhập kho ISBN' },
            { id: 'audit', label: 'Kiểm kê kho' },
          ] as const
        ).map((tab) => {
          const active = mode === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id)
                setFeedback(null)
              }}
              className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors ${
                active
                  ? 'bg-[#007A55] text-white shadow-sm'
                  : 'text-[#5B6472] hover:bg-[#F3F4F6] hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Camera quét mã */}
      <BarcodeCameraScanner
        onDetected={(code) => void processScannedCode(code)}
        paused={busy}
      />

      {/* Ô nhập tay / máy quét USB/Bluetooth */}
      <form
        onSubmit={handleManualSubmit}
        className="bg-white border border-[#D9DDE3] rounded-xl p-4 flex flex-col sm:flex-row gap-2"
      >
        <div className="relative flex-1">
          <BarcodeIcon className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            ref={manualInputRef}
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={
              mode === 'borrow' && !activeReader
                ? 'Quét hoặc nhập mã thẻ bạn đọc (VD: HS001)...'
                : mode === 'isbn'
                  ? 'Quét hoặc nhập mã ISBN trên bìa sau sách (VD: 9786042100007)...'
                  : 'Quét hoặc nhập mã vạch bản sách (VD: COPY-001)...'
            }
            className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !manualCode.trim()}
          className="px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#111827] text-white hover:bg-[#1F2937] disabled:opacity-50 transition-colors"
        >
          {busy ? 'Đang xử lý...' : 'Xác nhận mã'}
        </button>
      </form>

      {/* Thông báo kết quả tức thì */}
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'ok'
              ? 'bg-[#EBF5F1] border-[#BFE3D5] text-[#007A55]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Khu vực chi tiết theo từng chế độ */}
      {mode === 'borrow' && (
        <div className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#111827]">
              Giỏ mượn nhanh
            </h3>
            {activeReader && (
              <button
                type="button"
                onClick={() => {
                  setActiveReader(null)
                  setBorrowCopies([])
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#5B6472] hover:text-[#111827]"
              >
                <RefreshIcon className="w-3.5 h-3.5" />
                Đổi bạn đọc
              </button>
            )}
          </div>

          {!activeReader ? (
            <p className="text-xs text-[#5B6472]">
              Bước 1: Quét mã thẻ bạn đọc (QR hoặc mã vạch) để bắt đầu phiên
              mượn sách.
            </p>
          ) : (
            <div className="rounded-lg bg-[#F9FAFB] border border-[#E5E7EB] p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[#111827]">
                  {activeReader.fullName}{' '}
                  <span className="text-xs font-normal text-[#5B6472]">
                    ({activeReader.readerCode})
                  </span>
                </div>
                <div className="text-xs text-[#5B6472]">
                  {getReaderTypeLabel(activeReader.readerType)}
                  {activeReader.className ? ` · Lớp ${activeReader.className}` : ''}
                </div>
              </div>
              <StatusBadge badge={getCardStatusBadge(activeReader.cardStatus)} />
            </div>
          )}

          {borrowCopies.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#5B6472]">
                Sách đã quét ({borrowCopies.length} cuốn):
              </div>
              <ul className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg">
                {borrowCopies.map((copy) => (
                  <li
                    key={copy.barcode}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-sm"
                  >
                    <div>
                      <div className="font-medium text-[#111827]">
                        {copy.bookTitle}
                      </div>
                      <div className="text-xs text-[#5B6472]">
                        Mã: {copy.barcode}
                        {copy.bookIsbn ? ` · ISBN: ${copy.bookIsbn}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setBorrowCopies((prev) =>
                          prev.filter((c) => c.barcode !== copy.barcode)
                        )
                      }
                      className="text-xs font-medium text-[#DC2626] hover:underline"
                    >
                      Bỏ
                    </button>
                  </li>
                ))}
              </ul>

              <input
                type="text"
                value={borrowNote}
                onChange={(e) => setBorrowNote(e.target.value)}
                placeholder="Ghi chú phiếu mượn (không bắt buộc)..."
                className="w-full px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
              />

              <button
                type="button"
                onClick={() => void handleConfirmBorrow()}
                disabled={busy}
                className="w-full py-3 rounded-lg text-sm font-semibold bg-[#007A55] text-white hover:bg-[#006647] disabled:opacity-50 transition-colors"
              >
                {busy
                  ? 'Đang tạo phiếu...'
                  : `Xác nhận cho mượn (${borrowCopies.length} cuốn)`}
              </button>
            </div>
          )}
        </div>
      )}

      {mode === 'inspect' && inspectedCopy && (
        <div className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#111827]">
                {inspectedCopy.bookTitle}
              </h3>
              <p className="text-xs text-[#5B6472]">
                Mã bản sao: <strong>{inspectedCopy.barcode}</strong>
                {inspectedCopy.bookIsbn
                  ? ` · ISBN: ${inspectedCopy.bookIsbn}`
                  : ''}
              </p>
            </div>
            <StatusBadge badge={getCopyStatusBadge(inspectedCopy.status)} />
          </div>

          <div className="pt-2 border-t border-[#E5E7EB]">
            <div className="text-xs font-medium text-[#5B6472] mb-2">
              Cập nhật nhanh trạng thái bản sao:
            </div>
            <div className="flex flex-wrap gap-2">
              {COPY_STATUS_ACTIONS.map((action) => (
                <button
                  key={action.value}
                  type="button"
                  disabled={busy || inspectedCopy.status === action.value}
                  onClick={() => void handleQuickUpdateStatus(action.value)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D9DDE3] bg-white hover:bg-[#F3F4F6] disabled:opacity-40 transition-colors"
                >
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {mode === 'isbn' && isbnLookup && (
        <div className="space-y-4">
          {isbnLookup.existsInCatalog && isbnLookup.existingBook ? (
            <form
              onSubmit={handleCreateCopyForExistingBook}
              className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-[#007A55]">
                    Đã có trong danh mục
                  </span>
                  <h3 className="text-base font-semibold text-[#111827]">
                    {isbnLookup.existingBook.title}
                  </h3>
                  <p className="text-xs text-[#5B6472]">
                    ISBN: <strong>{isbnLookup.isbn}</strong> · Hiện có{' '}
                    {isbnLookup.existingBook.totalCopies} bản sao (
                    {isbnLookup.existingBook.availableCopies} sẵn sàng)
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#E5E7EB]">
                <input
                  type="text"
                  value={newCopyBarcode}
                  onChange={(e) => setNewCopyBarcode(e.target.value)}
                  placeholder="Mã vạch bản sao mới..."
                  required
                  className="flex-1 px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                />
                <button
                  type="submit"
                  disabled={busy || !newCopyBarcode.trim()}
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#007A55] text-white hover:bg-[#006647] disabled:opacity-50 transition-colors"
                >
                  Thêm bản sao mới
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleCreateBookAndCopy}
              className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
                    Đầu sách mới · ISBN {isbnLookup.isbn}
                  </span>
                  <h3 className="text-sm font-semibold text-[#111827]">
                    Kiểm tra thông tin & tạo bản sao đầu tiên
                  </h3>
                </div>
                {isbnLookup.suggestedAuthors.length > 0 && (
                  <span className="text-xs text-[#5B6472]">
                    Gợi ý tác giả: {isbnLookup.suggestedAuthors.join(', ')}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Tên sách *
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Nhập tên đầu sách..."
                    className="w-full px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Thể loại
                  </label>
                  <select
                    value={newCategoryId}
                    onChange={(e) => setNewCategoryId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                  >
                    <option value="">-- Chưa phân loại --</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Năm xuất bản
                  </label>
                  <input
                    type="number"
                    value={newPublishYear}
                    onChange={(e) => setNewPublishYear(e.target.value)}
                    placeholder="VD: 2024"
                    className="w-full px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Vị trí kệ
                  </label>
                  <input
                    type="text"
                    value={newShelfLocation}
                    onChange={(e) => setNewShelfLocation(e.target.value)}
                    placeholder="VD: Kệ A1"
                    className="w-full px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Mã vạch bản sao đầu tiên *
                  </label>
                  <input
                    type="text"
                    required
                    value={newCopyBarcode}
                    onChange={(e) => setNewCopyBarcode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Mô tả ngắn
                  </label>
                  <textarea
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Tóm tắt nội dung sách..."
                    className="w-full px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy || !newTitle.trim() || !newCopyBarcode.trim()}
                className="w-full py-2.5 rounded-lg text-sm font-semibold bg-[#007A55] text-white hover:bg-[#006647] disabled:opacity-50 transition-colors"
              >
                {busy ? 'Đang lưu...' : 'Tạo đầu sách & Bản sao mới'}
              </button>
            </form>
          )}

          {createdCopyLabel && <BookLabelCard copy={createdCopyLabel} />}
        </div>
      )}

      {mode === 'audit' && (
        <div className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-4">
          {!activeAudit ? (
            <>
              <form
                onSubmit={handleStartAudit}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={auditShelfInput}
                  onChange={(e) => setAuditShelfInput(e.target.value)}
                  placeholder="Nhập tên kệ cần kiểm (bỏ trống = kiểm toàn kho)..."
                  className="flex-1 px-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#007A55] text-white hover:bg-[#006647] disabled:opacity-50 transition-colors"
                >
                  Bắt đầu phiên kiểm kê
                </button>
              </form>

              {auditList.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#E5E7EB]">
                  <div className="text-xs font-semibold text-[#5B6472]">
                    Phiên kiểm kê gần đây:
                  </div>
                  <ul className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg">
                    {auditList.slice(0, 5).map((audit) => (
                      <li
                        key={audit.id}
                        className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[#111827]">
                            {audit.auditCode} ·{' '}
                            {audit.shelfLocation || 'Toàn kho'}
                          </div>
                          <div className="text-[#5B6472]">
                            Khớp: {audit.summary.matchedCount} · Thiếu:{' '}
                            {audit.summary.missingCount} · Dư/Sai kệ:{' '}
                            {audit.summary.unexpectedCount}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveAudit(audit)}
                          className="px-3 py-1.5 rounded-lg font-medium border border-[#D9DDE3] hover:bg-[#F3F4F6]"
                        >
                          {audit.status === 'IN_PROGRESS' ? 'Tiếp tục' : 'Xem'}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-[#111827]">
                    Phiên {activeAudit.auditCode} ·{' '}
                    {activeAudit.shelfLocation || 'Toàn kho'}
                  </div>
                  <div className="text-xs text-[#5B6472]">
                    Trạng thái:{' '}
                    {activeAudit.status === 'IN_PROGRESS'
                      ? 'Đang kiểm kê (quét liên tục từng cuốn trên kệ)'
                      : 'Đã hoàn tất'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {activeAudit.status === 'IN_PROGRESS' && (
                    <button
                      type="button"
                      onClick={() => void handleCompleteAudit()}
                      disabled={busy}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#111827] text-white hover:bg-[#1F2937] disabled:opacity-50"
                    >
                      Chốt kiểm kê
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveAudit(null)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#D9DDE3] hover:bg-[#F3F4F6]"
                  >
                    Đóng
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <button
                  type="button"
                  onClick={() => setAuditFilter('MATCHED')}
                  className={`p-3 rounded-lg border transition-colors ${
                    auditFilter === 'MATCHED'
                      ? 'bg-[#EBF5F1] border-[#007A55]'
                      : 'bg-[#F9FAFB] border-[#E5E7EB]'
                  }`}
                >
                  <div className="text-lg font-bold text-[#007A55]">
                    {activeAudit.summary.matchedCount}
                  </div>
                  <div className="text-xs text-[#5B6472]">Đã khớp</div>
                </button>
                <button
                  type="button"
                  onClick={() => setAuditFilter('MISSING')}
                  className={`p-3 rounded-lg border transition-colors ${
                    auditFilter === 'MISSING'
                      ? 'bg-[#FEF2F2] border-[#DC2626]'
                      : 'bg-[#F9FAFB] border-[#E5E7EB]'
                  }`}
                >
                  <div className="text-lg font-bold text-[#DC2626]">
                    {activeAudit.summary.missingCount}
                  </div>
                  <div className="text-xs text-[#5B6472]">Còn thiếu</div>
                </button>
                <button
                  type="button"
                  onClick={() => setAuditFilter('UNEXPECTED')}
                  className={`p-3 rounded-lg border transition-colors ${
                    auditFilter === 'UNEXPECTED'
                      ? 'bg-[#FFFBEB] border-[#D97706]'
                      : 'bg-[#F9FAFB] border-[#E5E7EB]'
                  }`}
                >
                  <div className="text-lg font-bold text-[#B45309]">
                    {activeAudit.summary.unexpectedCount}
                  </div>
                  <div className="text-xs text-[#5B6472]">Dư / Sai kệ</div>
                </button>
              </div>

              <ul className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg max-h-64 overflow-y-auto">
                {activeAudit.items
                  .filter((i) => i.matchStatus === auditFilter)
                  .map((item) => (
                    <li
                      key={item.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-medium text-[#111827]">
                          {item.bookTitle || item.barcode}
                        </div>
                        <div className="text-[#5B6472]">
                          Mã: {item.barcode}
                          {item.expectedShelf
                            ? ` · Kệ: ${item.expectedShelf}`
                            : ''}
                          {item.note ? ` · ${item.note}` : ''}
                        </div>
                      </div>
                    </li>
                  ))}
                {activeAudit.items.filter((i) => i.matchStatus === auditFilter)
                  .length === 0 && (
                  <li className="px-3 py-4 text-center text-xs text-[#5B6472]">
                    Không có bản sao nào trong nhóm này.
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Lịch sử quét trong phiên */}
      <div className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#111827]">
            Lịch sử quét gần đây
          </h3>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="text-xs text-[#5B6472] hover:text-[#111827]"
            >
              Xóa lịch sử
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-[#5B6472]">
            Chưa có lượt quét nào trong phiên làm việc này.
          </p>
        ) : (
          <ul className="divide-y divide-[#E5E7EB]">
            {history.map((item) => (
              <li key={item.id} className="py-2 flex items-start gap-3 text-xs">
                <span className="text-[#5B6472] tabular-nums shrink-0">
                  {item.time}
                </span>
                <span
                  className={`font-semibold shrink-0 ${
                    item.ok ? 'text-[#007A55]' : 'text-[#DC2626]'
                  }`}
                >
                  {item.ok ? 'OK' : 'LỖI'}
                </span>
                <div className="min-w-0">
                  <div className="text-[#111827] font-medium break-words">
                    {item.summary}
                  </div>
                  {item.detail && (
                    <div className="text-[#5B6472]">{item.detail}</div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
