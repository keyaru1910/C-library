import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api } from '../api'
import { BarcodeCameraScanner } from '../components/BarcodeCameraScanner'
import { BookLabelCard } from '../components/BookLabelCard'
import { BookPhotoCapture } from '../components/BookPhotoCapture'
import { BarcodeIcon, RefreshIcon } from '../components/Icons'
import { StatusBadge } from '../components/StatusBadge'
import type {
  AuditItemMatchStatus,
  BookCopy,
  BookImageAnalysisResponse,
  CatalogBook,
  CategoryDto,
  CopyStatus,
  InventoryAudit,
  IsbnLookupResponse,
  Loan,
  LoanItem,
  PageResponse,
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

  // Trạng thái cho chế độ Trả nhanh (hiển thị sách vừa trả)
  const [lastReturnedInfo, setLastReturnedInfo] = useState<{
    loanItem: LoanItem
    copy: BookCopy | null
    book: CatalogBook | null
  } | null>(null)

  // Trạng thái cho chế độ Tra cứu sách (theo mã bản sao hoặc ISBN)
  const [inspectedCopy, setInspectedCopy] = useState<BookCopy | null>(null)
  const [inspectedBook, setInspectedBook] = useState<CatalogBook | null>(null)
  const [inspectedBookCopies, setInspectedBookCopies] = useState<BookCopy[]>([])
  const [inspectedIsbnSuggestion, setInspectedIsbnSuggestion] =
    useState<IsbnLookupResponse | null>(null)
  const [quickSearchKeyword, setQuickSearchKeyword] = useState('')
  const [quickSearchResults, setQuickSearchResults] = useState<CatalogBook[]>(
    []
  )
  const [quickSearching, setQuickSearching] = useState(false)
  const [photoSearchResult, setPhotoSearchResult] =
    useState<BookImageAnalysisResponse | null>(null)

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

    // Lấy thêm thông tin bản sao và đầu sách để hiển thị thẻ sách vừa trả
    try {
      const copy = await api<BookCopy>(
        `/copies/barcode/${encodeURIComponent(returned.barcode)}`
      )
      const book = await api<CatalogBook>(`/catalog/books/${copy.bookId}`).catch(
        () => null
      )
      setLastReturnedInfo({ loanItem: returned, copy, book })
    } catch {
      setLastReturnedInfo({ loanItem: returned, copy: null, book: null })
    }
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

  const applyIsbnSuggestionToForm = (result: IsbnLookupResponse) => {
    setIsbnLookup(result)
    setCreatedCopyLabel(null)
    setNewCopyBarcode(generateCopyBarcode(result.isbn))
    setNewTitle(result.suggestedTitle ?? '')
    setNewDescription(result.suggestedDescription ?? '')
    setNewPublishYear(
      result.suggestedPublishYear ? String(result.suggestedPublishYear) : ''
    )
    setNewShelfLocation('')
    setNewCategoryId('')
  }

  const handleQuickCatalogSearch = async (keyword: string) => {
    const trimmed = keyword.trim()
    setQuickSearchKeyword(keyword)
    if (!trimmed) {
      setQuickSearchResults([])
      return
    }
    setQuickSearching(true)
    try {
      const page = await api<PageResponse<CatalogBook>>(
        `/catalog/books?keyword=${encodeURIComponent(trimmed)}&size=6`
      )
      setQuickSearchResults(page.content)
    } catch {
      setQuickSearchResults([])
    } finally {
      setQuickSearching(false)
    }
  }

  const handleAnalyzePhotos = async (
    frontImage: File,
    backImage?: File | null
  ) => {
    if (busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const formData = new FormData()
      formData.append('frontImage', frontImage)
      if (backImage) {
        formData.append('backImage', backImage)
      }

      const result = await api<BookImageAnalysisResponse>(
        '/catalog/analyze-images',
        {
          method: 'POST',
          body: formData,
        }
      )

      const providerLabel = result.provider === 'OPENAI' ? 'GPT' : 'Gemini'

      if (mode === 'inspect') {
        setInspectedCopy(null)
        setInspectedBook(null)
        setInspectedBookCopies([])
        setInspectedIsbnSuggestion(null)
        setPhotoSearchResult(result)

        if (result.matchedBooks.length > 0) {
          await handleSelectBookInInspect(result.matchedBooks[0])
          const text = `[${providerLabel}] Tìm thấy ${result.matchedBooks.length} đầu sách khớp: "${result.matchedBooks[0].title}"`
          setFeedback({ type: 'ok', text })
          pushHistory(result.title || 'Ảnh bìa', true, text)
        } else {
          const text = result.title
            ? `[${providerLabel}] Đọc được "${result.title}" nhưng chưa có trong kho thư viện`
            : `[${providerLabel}] Không đọc rõ tên sách từ ảnh`
          setFeedback({ type: result.title ? 'ok' : 'err', text })
          pushHistory(result.title || 'Ảnh bìa', Boolean(result.title), text)
        }
        return
      }

      // Chế độ Thêm sách (chụp 2 mặt)
      const matched = result.matchedBooks[0] ?? null
      const normalizedIsbn = result.isbn ?? ''
      setCreatedCopyLabel(null)
      setNewCopyBarcode(generateCopyBarcode(normalizedIsbn || 'BOOK'))
      setNewTitle(result.title ?? '')
      setNewDescription(result.description ?? '')
      setNewPublishYear(result.publishYear ? String(result.publishYear) : '')
      setNewShelfLocation('')
      setNewCategoryId('')

      setIsbnLookup({
        isbn: normalizedIsbn,
        existsInCatalog: Boolean(matched),
        existingBook: matched,
        suggestedTitle: result.title ?? null,
        suggestedDescription: result.description ?? null,
        suggestedAuthors: result.authors ?? [],
        suggestedPublisher: result.publisher ?? null,
        suggestedPublishYear: result.publishYear ?? null,
        source: result.provider,
      })

      const text = matched
        ? `[${providerLabel}] Đã có trong kho: "${matched.title}" — có thể thêm bản sao mới`
        : `[${providerLabel}] Đã trích xuất thông tin "${result.title ?? 'sách mới'}", vui lòng kiểm tra và lưu`
      setFeedback({ type: 'ok', text })
      pushHistory(normalizedIsbn || result.title || 'Ảnh 2 mặt', true, text)
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Không phân tích được ảnh bìa'
      setFeedback({ type: 'err', text: msg })
      pushHistory('Ảnh bìa', false, msg)
    } finally {
      setBusy(false)
    }
  }

  const handleSelectBookInInspect = async (book: CatalogBook) => {
    setInspectedIsbnSuggestion(null)
    setInspectedCopy(null)
    setInspectedBook(book)
    const copiesPage = await api<PageResponse<BookCopy>>(
      `/copies?bookId=${book.id}&size=20`
    ).catch(() => null)
    setInspectedBookCopies(copiesPage?.content ?? [])
    setQuickSearchResults([])
    setQuickSearchKeyword('')
  }

  const handleInspectScan = async (rawCode: string) => {
    setInspectedCopy(null)
    setInspectedBook(null)
    setInspectedBookCopies([])
    setInspectedIsbnSuggestion(null)

    try {
      const copy = await api<BookCopy>(
        `/copies/barcode/${encodeURIComponent(rawCode)}`
      )
      setInspectedCopy(copy)
      const book = await api<CatalogBook>(`/catalog/books/${copy.bookId}`).catch(
        () => null
      )
      setInspectedBook(book)
      const badge = getCopyStatusBadge(copy.status).label
      const text = `Tìm thấy "${copy.bookTitle}" (${copy.barcode}) — ${badge}`
      setFeedback({ type: 'ok', text })
      pushHistory(rawCode, true, text)
      return
    } catch (copyErr) {
      // Nếu không phải mã vạch bản sao, thử tra cứu theo mã ISBN trên bìa sách
      const normalizedIsbn = rawCode.replace(/[-\s]/g, '')
      const looksLikeIsbn = /^(97[89])?\d{9}[\dXx]$/.test(normalizedIsbn)
      if (!looksLikeIsbn) {
        throw copyErr
      }

      const isbnResult = await api<IsbnLookupResponse>(
        `/catalog/isbn/${encodeURIComponent(normalizedIsbn)}`
      )
      if (isbnResult.existsInCatalog && isbnResult.existingBook) {
        setInspectedBook(isbnResult.existingBook)
        const copiesPage = await api<PageResponse<BookCopy>>(
          `/copies?bookId=${isbnResult.existingBook.id}&size=20`
        ).catch(() => null)
        setInspectedBookCopies(copiesPage?.content ?? [])
        const text = `Tìm thấy đầu sách theo ISBN ${isbnResult.isbn}: "${isbnResult.existingBook.title}"`
        setFeedback({ type: 'ok', text })
        pushHistory(rawCode, true, text)
        return
      }

      setInspectedIsbnSuggestion(isbnResult)
      const text = isbnResult.suggestedTitle
        ? `ISBN ${isbnResult.isbn} chưa có trong kho (gợi ý: "${isbnResult.suggestedTitle}")`
        : `ISBN ${isbnResult.isbn} chưa có trong danh mục thư viện`
      setFeedback({ type: 'ok', text })
      pushHistory(rawCode, true, text)
    }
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
    <div className="max-w-4xl mx-auto space-y-3 sm:space-y-4">
      {/* Thanh chọn chế độ quét & chụp (cuộn ngang 1 dòng gọn trên điện thoại) */}
      <div className="bg-white border border-[#D9DDE3] rounded-xl p-1.5 flex sm:grid sm:grid-cols-5 gap-1.5 overflow-x-auto">
        {(
          [
            { id: 'return', label: 'Trả nhanh' },
            { id: 'borrow', label: 'Mượn nhanh' },
            { id: 'inspect', label: 'Tra cứu ảnh' },
            { id: 'isbn', label: 'Thêm sách 2 mặt' },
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
              className={`min-h-[42px] px-3.5 sm:px-2 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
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

      {/* Camera quét mã (cho Mượn / Trả / Kiểm kê) hoặc Chụp ảnh bìa AI (cho Tra cứu / Thêm sách) */}
      {mode === 'inspect' ? (
        <BookPhotoCapture
          variant="single"
          onAnalyze={handleAnalyzePhotos}
          loading={busy}
        />
      ) : mode === 'isbn' ? (
        <BookPhotoCapture
          variant="double"
          onAnalyze={handleAnalyzePhotos}
          loading={busy}
        />
      ) : (
        <BarcodeCameraScanner
          onDetected={(code) => void processScannedCode(code)}
          paused={busy}
        />
      )}

      {/* Ô nhập tay / máy quét USB/Bluetooth */}
      <form
        onSubmit={handleManualSubmit}
        className="bg-white border border-[#D9DDE3] rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row gap-2"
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
                  ? 'Hoặc nhập mã ISBN trên bìa sau (VD: 9786042100007)...'
                  : mode === 'inspect'
                    ? 'Hoặc nhập mã vạch / ISBN (VD: COPY-001, 978...)...'
                    : 'Quét hoặc nhập mã vạch bản sách (VD: COPY-001)...'
            }
            className="w-full min-h-[42px] pl-9 pr-3 py-2 text-sm border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
          />
        </div>
        <button
          type="submit"
          disabled={busy || !manualCode.trim()}
          className="min-h-[42px] px-4 py-2 rounded-lg text-sm font-semibold bg-[#111827] text-white hover:bg-[#1F2937] disabled:opacity-50 transition-colors"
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
      {mode === 'return' && lastReturnedInfo && (
        <div className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-[#007A55]">
                Sách vừa trả · Phiếu {lastReturnedInfo.loanItem.loanCode}
              </span>
              <h3 className="text-base font-semibold text-[#111827]">
                {lastReturnedInfo.book?.title ??
                  lastReturnedInfo.loanItem.bookTitle}
              </h3>
              <p className="text-xs text-[#5B6472]">
                Mã bản sao:{' '}
                <strong>{lastReturnedInfo.loanItem.barcode}</strong>
                {lastReturnedInfo.book?.isbn
                  ? ` · ISBN: ${lastReturnedInfo.book.isbn}`
                  : ''}
                {lastReturnedInfo.book?.shelfLocation
                  ? ` · Vị trí: ${lastReturnedInfo.book.shelfLocation}`
                  : ''}
              </p>
            </div>
            <StatusBadge
              badge={getLoanItemStatusBadge(lastReturnedInfo.loanItem.status)}
            />
          </div>
          {lastReturnedInfo.book && (
            <div className="text-xs text-[#5B6472] pt-1 border-t border-[#E5E7EB] flex flex-wrap gap-x-4 gap-y-1">
              {lastReturnedInfo.book.authors.length > 0 && (
                <span>
                  Tác giả:{' '}
                  {lastReturnedInfo.book.authors.map((a) => a.name).join(', ')}
                </span>
              )}
              {lastReturnedInfo.book.category?.name && (
                <span>Thể loại: {lastReturnedInfo.book.category.name}</span>
              )}
              <span>
                Kho hiện có: {lastReturnedInfo.book.availableCopies}/
                {lastReturnedInfo.book.totalCopies} bản
              </span>
            </div>
          )}
        </div>
      )}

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

      {mode === 'inspect' &&
        (inspectedCopy ||
          inspectedBook ||
          inspectedIsbnSuggestion ||
          photoSearchResult) && (
          <div className="bg-white border border-[#D9DDE3] rounded-xl p-4 space-y-3">
            {inspectedCopy ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[#111827]">
                      {inspectedBook?.title ?? inspectedCopy.bookTitle}
                    </h3>
                    <p className="text-xs text-[#5B6472]">
                      Mã bản sao: <strong>{inspectedCopy.barcode}</strong>
                      {inspectedCopy.bookIsbn
                        ? ` · ISBN: ${inspectedCopy.bookIsbn}`
                        : ''}
                      {inspectedBook?.shelfLocation
                        ? ` · Vị trí: ${inspectedBook.shelfLocation}`
                        : ''}
                    </p>
                  </div>
                  <StatusBadge badge={getCopyStatusBadge(inspectedCopy.status)} />
                </div>

                {inspectedBook && (
                  <div className="text-xs text-[#5B6472] space-y-1 pt-2 border-t border-[#E5E7EB]">
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      {inspectedBook.authors.length > 0 && (
                        <span>
                          Tác giả:{' '}
                          <strong className="text-[#111827]">
                            {inspectedBook.authors
                              .map((a) => a.name)
                              .join(', ')}
                          </strong>
                        </span>
                      )}
                      {inspectedBook.category?.name && (
                        <span>
                          Thể loại:{' '}
                          <strong className="text-[#111827]">
                            {inspectedBook.category.name}
                          </strong>
                        </span>
                      )}
                      {inspectedBook.publisher?.name && (
                        <span>NXB: {inspectedBook.publisher.name}</span>
                      )}
                      {inspectedBook.publishYear && (
                        <span>Năm XB: {inspectedBook.publishYear}</span>
                      )}
                      <span>
                        Tồn kho: {inspectedBook.availableCopies}/
                        {inspectedBook.totalCopies} bản sẵn sàng
                      </span>
                    </div>
                    {inspectedBook.description && (
                      <p className="text-[#5B6472] line-clamp-2">
                        {inspectedBook.description}
                      </p>
                    )}
                  </div>
                )}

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
              </>
            ) : inspectedBook ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-[#007A55]">
                      Đầu sách theo ISBN {inspectedBook.isbn}
                    </span>
                    <h3 className="text-base font-semibold text-[#111827]">
                      {inspectedBook.title}
                    </h3>
                    <div className="text-xs text-[#5B6472] flex flex-wrap gap-x-4 gap-y-1 mt-1">
                      {inspectedBook.authors.length > 0 && (
                        <span>
                          Tác giả:{' '}
                          {inspectedBook.authors.map((a) => a.name).join(', ')}
                        </span>
                      )}
                      {inspectedBook.category?.name && (
                        <span>Thể loại: {inspectedBook.category.name}</span>
                      )}
                      {inspectedBook.shelfLocation && (
                        <span>Vị trí: {inspectedBook.shelfLocation}</span>
                      )}
                      <span>
                        Sẵn sàng: {inspectedBook.availableCopies}/
                        {inspectedBook.totalCopies} bản
                      </span>
                    </div>
                  </div>
                </div>

                {inspectedBookCopies.length > 0 && (
                  <div className="pt-2 border-t border-[#E5E7EB] space-y-2">
                    <div className="text-xs font-medium text-[#5B6472]">
                      Danh sách bản sao trong kho ({inspectedBookCopies.length}):
                    </div>
                    <ul className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg max-h-52 overflow-y-auto">
                      {inspectedBookCopies.map((copy) => (
                        <li
                          key={copy.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-mono font-medium text-[#111827]">
                            {copy.barcode}
                          </span>
                          <StatusBadge badge={getCopyStatusBadge(copy.status)} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : inspectedIsbnSuggestion ? (
              <div className="space-y-3">
                  <div>
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
                      Chưa có trong thư viện · ISBN{' '}
                      {inspectedIsbnSuggestion.isbn}
                    </span>
                    <h3 className="text-base font-semibold text-[#111827]">
                      {inspectedIsbnSuggestion.suggestedTitle ||
                        'Không tìm thấy tên sách tự động'}
                    </h3>
                    {inspectedIsbnSuggestion.suggestedAuthors.length > 0 && (
                      <p className="text-xs text-[#5B6472]">
                        Tác giả:{' '}
                        {inspectedIsbnSuggestion.suggestedAuthors.join(', ')}
                      </p>
                    )}
                    {inspectedIsbnSuggestion.suggestedDescription && (
                      <p className="text-xs text-[#5B6472] mt-1 line-clamp-2">
                        {inspectedIsbnSuggestion.suggestedDescription}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        applyIsbnSuggestionToForm(inspectedIsbnSuggestion)
                        setMode('isbn')
                      }}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#007A55] text-white hover:bg-[#006647] transition-colors"
                    >
                      Chuyển sang Nhập kho ISBN
                    </button>
                    <a
                      href={`https://www.google.com/search?q=${encodeURIComponent(`ISBN ${inspectedIsbnSuggestion.isbn}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-2 rounded-lg text-xs font-medium border border-[#D9DDE3] text-[#111827] hover:bg-[#F3F4F6] transition-colors"
                    >
                      Tra Google theo mã này
                    </a>
                  </div>

                  {!inspectedIsbnSuggestion.suggestedTitle && (
                    <div className="pt-3 border-t border-[#E5E7EB] space-y-2">
                      <p className="text-xs text-[#5B6472]">
                        API quốc tế (Open Library / Google Books) chưa có dữ liệu
                        cho mã này. Bạn có thể gõ tên sách để tìm nhanh trong kho:
                      </p>
                      <input
                        type="text"
                        value={quickSearchKeyword}
                        onChange={(e) =>
                          void handleQuickCatalogSearch(e.target.value)
                        }
                        placeholder="Gõ tên sách hoặc tác giả trong kho..."
                        className="w-full px-3 py-2 text-xs border border-[#D9DDE3] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#007A55]/30 focus:border-[#007A55]"
                      />
                      {quickSearching && (
                        <div className="text-xs text-[#5B6472]">
                          Đang tìm trong kho...
                        </div>
                      )}
                      {quickSearchResults.length > 0 && (
                        <ul className="divide-y divide-[#E5E7EB] border border-[#E5E7EB] rounded-lg">
                          {quickSearchResults.map((book) => (
                            <li
                              key={book.id}
                              className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <div className="font-medium text-[#111827]">
                                  {book.title}
                                </div>
                                <div className="text-[#5B6472]">
                                  {book.isbn ? `ISBN: ${book.isbn} · ` : ''}
                                  {book.availableCopies}/{book.totalCopies} bản
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleSelectBookInInspect(book)
                                }
                                className="px-2.5 py-1 rounded bg-[#EBF5F1] text-[#007A55] font-semibold hover:bg-[#D1FAE5]"
                              >
                                Xem sách
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              ) : (
              photoSearchResult && (
                <div className="space-y-3">
                  <div>
                    <span className="inline-block text-[11px] font-semibold uppercase tracking-wide text-[#B45309]">
                      AI ({photoSearchResult.provider === 'OPENAI' ? 'GPT' : 'Gemini'}) · Chưa tìm thấy trong kho
                    </span>
                    <h3 className="text-base font-semibold text-[#111827]">
                      {photoSearchResult.title || 'Chưa đọc được tên sách từ ảnh'}
                    </h3>
                    {photoSearchResult.authors.length > 0 && (
                      <p className="text-xs text-[#5B6472]">
                        Tác giả: {photoSearchResult.authors.join(', ')}
                      </p>
                    )}
                    {photoSearchResult.isbn && (
                      <p className="text-xs text-[#5B6472]">
                        ISBN: {photoSearchResult.isbn}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const normIsbn = photoSearchResult.isbn ?? ''
                      setIsbnLookup({
                        isbn: normIsbn,
                        existsInCatalog: false,
                        existingBook: null,
                        suggestedTitle: photoSearchResult.title ?? null,
                        suggestedDescription:
                          photoSearchResult.description ?? null,
                        suggestedAuthors: photoSearchResult.authors ?? [],
                        suggestedPublisher: photoSearchResult.publisher ?? null,
                        suggestedPublishYear:
                          photoSearchResult.publishYear ?? null,
                        source: photoSearchResult.provider,
                      })
                      setNewTitle(photoSearchResult.title ?? '')
                      setNewDescription(photoSearchResult.description ?? '')
                      setNewPublishYear(
                        photoSearchResult.publishYear
                          ? String(photoSearchResult.publishYear)
                          : ''
                      )
                      setNewCopyBarcode(
                        generateCopyBarcode(normIsbn || 'BOOK')
                      )
                      setMode('isbn')
                    }}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#007A55] text-white hover:bg-[#006647] transition-colors"
                  >
                    Chuyển sang Thêm sách mới
                  </button>
                </div>
              )
            )}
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
                <div className="flex items-center gap-2">
                  {isbnLookup.suggestedAuthors.length > 0 && (
                    <span className="text-xs text-[#5B6472]">
                      Gợi ý tác giả: {isbnLookup.suggestedAuthors.join(', ')}
                    </span>
                  )}
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(`ISBN ${isbnLookup.isbn}`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg text-xs font-medium border border-[#D9DDE3] text-[#111827] hover:bg-[#F3F4F6] transition-colors"
                  >
                    Tra Google
                  </a>
                </div>
              </div>

              {isbnLookup.source === 'NONE' && (
                <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] p-3 text-xs text-[#92400E] space-y-2">
                  <div>
                    Không tự lấy được dữ liệu từ Open Library / Google Books
                    (thường gặp với sách Việt Nam mã 893/978604 hoặc khi API bị
                    giới hạn lượt gọi). Bạn có thể bấm <strong>Tra Google</strong>{' '}
                    hoặc tìm nhanh sách đã có sẵn trong kho để thêm bản sao:
                  </div>
                  <input
                    type="text"
                    value={quickSearchKeyword}
                    onChange={(e) =>
                      void handleQuickCatalogSearch(e.target.value)
                    }
                    placeholder="Tìm nhanh đầu sách đã có trong kho theo tên..."
                    className="w-full px-3 py-1.5 text-xs bg-white text-[#111827] border border-[#FCD34D] rounded-lg focus:outline-none"
                  />
                  {quickSearchResults.length > 0 && (
                    <ul className="divide-y divide-[#FDE68A] bg-white border border-[#FCD34D] rounded-lg">
                      {quickSearchResults.map((book) => (
                        <li
                          key={book.id}
                          className="px-3 py-2 flex items-center justify-between gap-2 text-[#111827]"
                        >
                          <span>
                            <strong>{book.title}</strong> ({book.totalCopies}{' '}
                            bản)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setIsbnLookup({
                                ...isbnLookup,
                                existsInCatalog: true,
                                existingBook: book,
                              })
                              setQuickSearchResults([])
                              setQuickSearchKeyword('')
                            }}
                            className="px-2.5 py-1 rounded bg-[#007A55] text-white font-semibold"
                          >
                            Chọn sách này
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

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
