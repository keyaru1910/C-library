import { useEffect, useState, type FormEvent } from 'react'
import { api } from '../api'
import { SearchIcon } from '../components/Icons'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../context/AuthContext'
import type {
  BookCopy,
  CatalogBook,
  CategoryDto,
  PageResponse,
} from '../types/library'
import { getCopyStatusBadge } from '../utils/labels'

export function CatalogPage() {
  const { isStaff } = useAuth()
  const [books, setBooks] = useState<CatalogBook[]>([])
  const [categories, setCategories] = useState<CategoryDto[]>([])
  const [keyword, setKeyword] = useState('')
  const [selectedBook, setSelectedBook] = useState<CatalogBook | null>(null)
  const [copies, setCopies] = useState<BookCopy[]>([])

  const [showAddBook, setShowAddBook] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newIsbn, setNewIsbn] = useState('')
  const [newShelf, setNewShelf] = useState('')
  const [newCategoryId, setNewCategoryId] = useState('')

  const [editingBook, setEditingBook] = useState<CatalogBook | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editIsbn, setEditIsbn] = useState('')
  const [editShelf, setEditShelf] = useState('')
  const [editCategoryId, setEditCategoryId] = useState('')
  const [editPublishYear, setEditPublishYear] = useState('')
  const [editDescription, setEditDescription] = useState('')

  const [newBarcode, setNewBarcode] = useState('')
  const [copyMessage, setCopyMessage] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)
  const [message, setMessage] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  const loadBooks = async (kw = keyword) => {
    try {
      const data = await api<PageResponse<CatalogBook>>(
        `/catalog/books?keyword=${encodeURIComponent(kw)}&size=30`
      )
      setBooks(data.content)
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được danh mục sách',
      })
    }
  }

  const loadCategories = async () => {
    try {
      const cats = await api<CategoryDto[]>('/catalog/categories')
      setCategories(cats)
    } catch {
      // Bỏ qua nếu chưa có thể loại
    }
  }

  useEffect(() => {
    void loadBooks('')
    void loadCategories()
  }, [])

  const openCopies = async (book: CatalogBook) => {
    setSelectedBook(book)
    setCopyMessage(null)
    try {
      const [copiesData, freshBook] = await Promise.all([
        api<PageResponse<BookCopy>>(`/copies?bookId=${book.id}&size=50`),
        api<CatalogBook>(`/catalog/books/${book.id}`),
      ])
      setCopies(copiesData.content)
      setSelectedBook(freshBook)
    } catch (err) {
      setCopyMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không tải được bản sách',
      })
    }
  }

  const handleCreateBook = async (e: FormEvent) => {
    e.preventDefault()
    setMessage(null)
    try {
      await api<CatalogBook>('/catalog/books', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          isbn: newIsbn.trim() || null,
          shelfLocation: newShelf.trim() || null,
          categoryId: newCategoryId ? Number(newCategoryId) : null,
          archived: false,
        }),
      })
      setNewTitle('')
      setNewIsbn('')
      setNewShelf('')
      setNewCategoryId('')
      setShowAddBook(false)
      setMessage({ type: 'ok', text: 'Đã thêm đầu sách mới thành công' })
      await loadBooks()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Thêm đầu sách thất bại',
      })
    }
  }

  const openEditBook = (book: CatalogBook) => {
    setEditingBook(book)
    setEditTitle(book.title)
    setEditIsbn(book.isbn ?? '')
    setEditShelf(book.shelfLocation ?? '')
    setEditCategoryId(book.category?.id ? String(book.category.id) : '')
    setEditPublishYear(book.publishYear ? String(book.publishYear) : '')
    setEditDescription(book.description ?? '')
  }

  const handleUpdateBook = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingBook) return
    setMessage(null)
    const parsedYear = editPublishYear.trim() ? Number(editPublishYear.trim()) : null
    try {
      await api<CatalogBook>(`/catalog/books/${editingBook.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editTitle.trim(),
          isbn: editIsbn.trim() || null,
          shelfLocation: editShelf.trim() || null,
          categoryId: editCategoryId ? Number(editCategoryId) : null,
          publisherId: editingBook.publisher?.id ?? null,
          publishYear: Number.isNaN(parsedYear) ? null : parsedYear,
          description: editDescription.trim() || null,
          authorIds: editingBook.authors.map((a) => a.id),
          archived: editingBook.archived,
        }),
      })
      setEditingBook(null)
      setMessage({ type: 'ok', text: 'Đã cập nhật thông tin đầu sách' })
      await loadBooks()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Cập nhật đầu sách thất bại',
      })
    }
  }

  const handleDeleteBook = async (book: CatalogBook) => {
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa đầu sách "${book.title}"? Tất cả bản sách chưa từng mượn/trả của đầu sách này cũng sẽ bị xóa.`
      )
    ) {
      return
    }
    setMessage(null)
    try {
      await api<void>(`/catalog/books/${book.id}`, { method: 'DELETE' })
      if (selectedBook?.id === book.id) {
        setSelectedBook(null)
      }
      setMessage({ type: 'ok', text: `Đã xóa đầu sách "${book.title}"` })
      await loadBooks()
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xóa đầu sách thất bại',
      })
    }
  }

  const handleAddCopy = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedBook || !newBarcode.trim()) return
    setCopyMessage(null)
    try {
      await api<BookCopy>('/copies', {
        method: 'POST',
        body: JSON.stringify({
          bookId: selectedBook.id,
          barcode: newBarcode.trim(),
        }),
      })
      setNewBarcode('')
      await openCopies(selectedBook)
      setCopyMessage({ type: 'ok', text: 'Đã thêm bản sách vật lý' })
      await loadBooks()
    } catch (err) {
      setCopyMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Thêm bản sách thất bại',
      })
    }
  }

  const handleDeleteCopy = async (copy: BookCopy) => {
    if (!selectedBook) return
    if (
      !window.confirm(
        `Bạn có chắc muốn xóa bản sách có mã vạch "${copy.barcode}"?`
      )
    ) {
      return
    }
    setCopyMessage(null)
    try {
      await api<void>(`/copies/${copy.id}`, { method: 'DELETE' })
      await openCopies(selectedBook)
      setCopyMessage({ type: 'ok', text: `Đã xóa bản sách ${copy.barcode}` })
      await loadBooks()
    } catch (err) {
      setCopyMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Xóa bản sách thất bại',
      })
    }
  }

  const handleReserve = async (bookId: number) => {
    setMessage(null)
    try {
      await api('/reservations', {
        method: 'POST',
        body: JSON.stringify({ bookId }),
      })
      setMessage({ type: 'ok', text: 'Đã gửi yêu cầu đặt trước sách thành công' })
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Đặt trước thất bại',
      })
    }
  }

  const handleSelfBorrow = async (book: CatalogBook) => {
    setMessage(null)
    try {
      const loan = await api<{
        loanCode: string
        items: Array<{ barcode: string; dueDate?: string | null }>
      }>('/circulation/self-borrow', {
        method: 'POST',
        body: JSON.stringify({ bookId: book.id }),
      })
      const firstItem = loan.items[0]
      setMessage({
        type: 'ok',
        text: firstItem
          ? `Đã gửi yêu cầu mượn "${book.title}" (Phiếu ${loan.loanCode} • Mã vạch ${firstItem.barcode}). Vui lòng chờ quản trị viên xác nhận và điền hạn trả.`
          : `Đã gửi yêu cầu mượn "${book.title}" (Phiếu ${loan.loanCode}). Vui lòng chờ quản trị viên xác nhận.`,
      })
      await loadBooks(keyword)
    } catch (err) {
      setMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gửi yêu cầu mượn thất bại',
      })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void loadBooks(keyword)
          }}
          className="flex gap-2 flex-1 max-w-md"
        >
          <div className="relative flex-1">
            <SearchIcon className="w-4 h-4 text-[#5B6472] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Tìm theo tên sách, mã ISBN, tác giả..."
              className="ui-input w-full pl-9"
            />
          </div>
          <button type="submit" className="ui-btn-secondary shrink-0">
            Tìm kiếm
          </button>
        </form>

        {isStaff && (
          <button
            onClick={() => setShowAddBook((v) => !v)}
            className="ui-btn-primary shrink-0"
          >
            {showAddBook ? 'Đóng biểu mẫu' : '+ Thêm đầu sách'}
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

      {showAddBook && isStaff && (
        <form
          onSubmit={handleCreateBook}
          className="ui-card p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <input
            type="text"
            required
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Tên đầu sách *"
            className="ui-input"
          />
          <input
            type="text"
            value={newIsbn}
            onChange={(e) => setNewIsbn(e.target.value)}
            placeholder="Mã ISBN (không bắt buộc)"
            className="ui-input"
          />
          <input
            type="text"
            value={newShelf}
            onChange={(e) => setNewShelf(e.target.value)}
            placeholder="Vị trí kệ (VD: Kệ A2)"
            className="ui-input"
          />
          <div className="flex gap-2">
            <select
              value={newCategoryId}
              onChange={(e) => setNewCategoryId(e.target.value)}
              className="ui-input flex-1"
            >
              <option value="">-- Thể loại --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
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
                <th className="px-4">Đầu sách</th>
                <th className="px-4">Thể loại / Vị trí kệ</th>
                <th className="px-4">Bản sách sẵn sàng</th>
                <th className="px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D9DDE3]">
              {books.map((book) => (
                <tr key={book.id} className="h-10 hover:bg-[#F6F7F8] transition-colors">
                  <td className="px-4 py-2">
                    <div className="font-semibold text-[#111827]">{book.title}</div>
                    <div className="text-[12px] text-[#5B6472]">
                      {book.isbn ? `ISBN: ${book.isbn}` : 'Chưa có ISBN'}
                      {book.authors.length > 0 &&
                        ` • ${book.authors.map((a) => a.name).join(', ')}`}
                    </div>
                  </td>
                  <td className="px-4 py-2 text-[13px]">
                    <div className="text-[#111827]">
                      {book.category?.name ?? 'Chưa phân loại'}
                    </div>
                    <div className="text-[12px] text-[#5B6472]">
                      {book.shelfLocation ?? '—'}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] text-[13px] font-medium ${
                        book.availableCopies > 0
                          ? 'bg-[#EBF5F1] text-[#007A55] border border-[#BFE3D5]'
                          : 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]'
                      }`}
                    >
                      {book.availableCopies} / {book.totalCopies} bản
                    </span>
                  </td>
                  <td className="px-4 py-2 text-right space-x-3 whitespace-nowrap">
                    <button
                      onClick={() => void openCopies(book)}
                      className="text-[13px] font-medium text-[#007A55] hover:underline"
                    >
                      Xem bản sách
                    </button>
                    {isStaff && (
                      <>
                        <button
                          onClick={() => openEditBook(book)}
                          className="text-[13px] font-medium text-[#1D4ED8] hover:underline"
                        >
                          Sửa
                        </button>
                        <button
                          onClick={() => void handleDeleteBook(book)}
                          className="text-[13px] font-medium text-[#DC2626] hover:underline"
                        >
                          Xóa
                        </button>
                      </>
                    )}
                    {!isStaff && book.availableCopies > 0 && (
                      <button
                        onClick={() => void handleSelfBorrow(book)}
                        className="text-[13px] font-medium text-[#1D4ED8] hover:underline"
                      >
                        Yêu cầu mượn
                      </button>
                    )}
                    {!isStaff && book.availableCopies === 0 && (
                      <button
                        onClick={() => void handleReserve(book.id)}
                        className="text-[13px] font-medium text-[#B45309] hover:underline"
                      >
                        Đặt trước
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {books.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-10 text-center text-[#5B6472]"
                  >
                    Không có đầu sách nào phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Hộp thoại chỉnh sửa thông tin đầu sách */}
      {editingBook && (
        <div className="fixed inset-0 z-30 bg-[#111827]/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateBook}
            className="bg-white border border-[#D9DDE3] rounded-[8px] w-full max-w-lg p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center pb-3 border-b border-[#D9DDE3]">
              <h2 className="text-[16px] font-bold text-[#111827]">
                Chỉnh sửa thông tin sách
              </h2>
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="w-8 h-8 rounded-[6px] flex items-center justify-center text-[#5B6472] hover:text-[#111827] hover:bg-[#F6F7F8] text-lg font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[13px] font-medium text-[#374151] mb-1">
                  Tên đầu sách *
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="ui-input w-full"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-[#374151] mb-1">
                    Mã ISBN
                  </label>
                  <input
                    type="text"
                    value={editIsbn}
                    onChange={(e) => setEditIsbn(e.target.value)}
                    placeholder="Không bắt buộc"
                    className="ui-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#374151] mb-1">
                    Thể loại
                  </label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="ui-input w-full"
                  >
                    <option value="">-- Thể loại --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-[#374151] mb-1">
                    Vị trí kệ
                  </label>
                  <input
                    type="text"
                    value={editShelf}
                    onChange={(e) => setEditShelf(e.target.value)}
                    placeholder="VD: Kệ A2"
                    className="ui-input w-full"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#374151] mb-1">
                    Năm xuất bản
                  </label>
                  <input
                    type="number"
                    min={1000}
                    max={2100}
                    value={editPublishYear}
                    onChange={(e) => setEditPublishYear(e.target.value)}
                    placeholder="VD: 2024"
                    className="ui-input w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-[#374151] mb-1">
                  Mô tả
                </label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Mô tả ngắn về nội dung sách..."
                  className="ui-input w-full"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#D9DDE3]">
              <button
                type="button"
                onClick={() => setEditingBook(null)}
                className="ui-btn-secondary"
              >
                Hủy
              </button>
              <button type="submit" className="ui-btn-primary">
                Lưu thay đổi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hộp thoại danh sách bản sách vật lý */}
      {selectedBook && (
        <div className="fixed inset-0 z-30 bg-[#111827]/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#D9DDE3] rounded-[8px] w-full max-w-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-start gap-4 pb-3 border-b border-[#D9DDE3]">
              <div>
                <h2 className="text-[16px] font-bold text-[#111827]">
                  Bản sách vật lý: {selectedBook.title}
                </h2>
                <p className="text-[13px] text-[#5B6472] mt-0.5">
                  Tổng số: {selectedBook.totalCopies} • Sẵn sàng:{' '}
                  {selectedBook.availableCopies}
                </p>
              </div>
              <button
                onClick={() => setSelectedBook(null)}
                className="w-8 h-8 rounded-[6px] flex items-center justify-center text-[#5B6472] hover:text-[#111827] hover:bg-[#F6F7F8] text-lg font-bold"
              >
                ×
              </button>
            </div>

            {isStaff && (
              <form onSubmit={handleAddCopy} className="flex gap-2">
                <input
                  type="text"
                  required
                  value={newBarcode}
                  onChange={(e) => setNewBarcode(e.target.value)}
                  placeholder="Nhập/quét mã vạch bản sách mới (VD: BK-0001)"
                  className="ui-input flex-1"
                />
                <button type="submit" className="ui-btn-primary shrink-0">
                  + Thêm bản
                </button>
              </form>
            )}

            {copyMessage && (
              <div
                className={`rounded-[6px] px-3 py-2 text-[13px] font-medium border flex items-center justify-between gap-3 ${
                  copyMessage.type === 'ok'
                    ? 'bg-[#EBF5F1] border-[#BFE3D5] text-[#007A55]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'
                }`}
              >
                <span>{copyMessage.text}</span>
                <button
                  type="button"
                  onClick={() => setCopyMessage(null)}
                  className="text-[12px] font-semibold underline"
                >
                  Đóng
                </button>
              </div>
            )}

            <div className="divide-y divide-[#D9DDE3] border border-[#D9DDE3] rounded-[6px] overflow-hidden">
              {copies.map((copy) => (
                <div
                  key={copy.id}
                  className="px-3.5 py-2 flex justify-between items-center gap-3 text-[13px] bg-white hover:bg-[#F6F7F8]"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[#111827]">
                      {copy.barcode}
                    </span>
                    {copy.conditionNote && (
                      <span className="text-[#5B6472] ml-2">
                        ({copy.conditionNote})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge badge={getCopyStatusBadge(copy.status)} />
                    {isStaff && copy.status !== 'BORROWED' && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteCopy(copy)}
                        className="text-[12px] font-medium text-[#DC2626] hover:underline"
                      >
                        Xóa bản
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {copies.length === 0 && (
                <div className="px-4 py-8 text-center text-[13px] text-[#5B6472]">
                  Chưa có bản sách vật lý nào cho đầu sách này.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
