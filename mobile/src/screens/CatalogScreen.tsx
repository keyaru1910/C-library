import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../services/apiClient'
import { addScanHistoryItem } from '../services/scanHistory'
import { COPY_STATUS_LABELS, useTheme } from '../theme/ThemeContext'
import type {
  BookCopy,
  CatalogBook,
  CategoryDto,
  PageResponse,
} from '../types/library'

const PAGE_SIZE = 20

function buildAutoBarcode(isbn?: string | null): string {
  const suffix = String(Date.now()).slice(-5)
  const shortIsbn = (isbn ?? '').replace(/[^0-9A-Za-z]/g, '').slice(-4) || 'BOOK'
  return `BC-${shortIsbn}-${suffix}`
}

/**
 * Màn hình Kho sách (Tab 3): tra cứu theo từ khóa, lọc theo thể loại và xem/thêm bản sao.
 */
export function CatalogScreen() {
  const { isStaff } = useAuth()
  const { theme } = useTheme()

  const [keyword, setKeyword] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null
  )
  const [categories, setCategories] = useState<CategoryDto[]>([])
  const [books, setBooks] = useState<CatalogBook[]>([])
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)

  // Modal chi tiết sách
  const [activeBook, setActiveBook] = useState<CatalogBook | null>(null)
  const [bookCopies, setBookCopies] = useState<BookCopy[]>([])
  const [loadingCopies, setLoadingCopies] = useState(false)
  const [newBarcode, setNewBarcode] = useState('')
  const [addingCopy, setAddingCopy] = useState(false)
  const [requestingBorrow, setRequestingBorrow] = useState(false)

  const fetchCategories = useCallback(async () => {
    try {
      const list = await apiRequest<CategoryDto[]>('/catalog/categories')
      setCategories(list)
    } catch {
      // Bỏ qua nếu chưa có thể loại
    }
  }, [])

  const fetchBooks = useCallback(
    async (
      targetPage: number,
      append: boolean,
      searchKeyword: string,
      categoryId: number | null
    ) => {
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
      }
      setErrorText(null)

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          size: String(PAGE_SIZE),
        })
        if (searchKeyword.trim()) {
          params.set('keyword', searchKeyword.trim())
        }
        if (categoryId !== null) {
          params.set('categoryId', String(categoryId))
        }

        const res = await apiRequest<PageResponse<CatalogBook>>(
          `/catalog/books?${params.toString()}`
        )

        setBooks((prev) => (append ? [...prev, ...res.content] : res.content))
        setPage(res.number)
        setHasMore(res.number + 1 < res.totalPages)
      } catch (err) {
        setErrorText(
          err instanceof Error ? err.message : 'Không tải được danh mục sách.'
        )
      } finally {
        setLoading(false)
        setLoadingMore(false)
        setRefreshing(false)
      }
    },
    []
  )

  useEffect(() => {
    void fetchCategories()
    void fetchBooks(0, false, '', null)
  }, [fetchCategories, fetchBooks])

  const handleSearchSubmit = () => {
    void fetchBooks(0, false, keyword, selectedCategoryId)
  }

  const handleSelectCategory = (catId: number | null) => {
    setSelectedCategoryId(catId)
    void fetchBooks(0, false, keyword, catId)
  }

  const handleRefresh = () => {
    setRefreshing(true)
    void fetchBooks(0, false, keyword, selectedCategoryId)
  }

  const openBookDetail = async (book: CatalogBook) => {
    setActiveBook(book)
    setNewBarcode(buildAutoBarcode(book.isbn))
    setLoadingCopies(true)
    try {
      const [freshBook, copiesPage] = await Promise.all([
        apiRequest<CatalogBook>(`/catalog/books/${book.id}`).catch(() => book),
        apiRequest<PageResponse<BookCopy>>(
          `/copies?bookId=${book.id}&size=50`
        ),
      ])
      setActiveBook(freshBook)
      setBookCopies(copiesPage.content)
    } catch {
      setBookCopies([])
    } finally {
      setLoadingCopies(false)
    }
  }

  const handleAddCopy = async () => {
    if (!activeBook || !newBarcode.trim() || addingCopy) return
    setAddingCopy(true)
    try {
      const created = await apiRequest<BookCopy>('/copies', {
        method: 'POST',
        body: JSON.stringify({
          bookId: activeBook.id,
          barcode: newBarcode.trim(),
        }),
      })
      setBookCopies((prev) => [created, ...prev])
      setNewBarcode(buildAutoBarcode(activeBook.isbn))
      await addScanHistoryItem({
        type: 'add_copy',
        title: activeBook.title,
        subtitle: `Thêm bản sao ${created.barcode}`,
      })
      Alert.alert('Thành công', `Đã thêm bản sao ${created.barcode}`)
      void fetchBooks(0, false, keyword, selectedCategoryId)
    } catch (err) {
      Alert.alert(
        'Không thể thêm bản sao',
        err instanceof Error ? err.message : 'Vui lòng thử lại.'
      )
    } finally {
      setAddingCopy(false)
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Thanh tìm kiếm */}
      <View
        style={[
          styles.searchBarContainer,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View
          style={[
            styles.searchInputBox,
            { backgroundColor: theme.surfaceAlt, borderColor: theme.border },
          ]}
        >
          <Ionicons name="search" size={18} color={theme.textMuted} />
          <TextInput
            value={keyword}
            onChangeText={setKeyword}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
            placeholder="Tìm tên sách, tác giả, ISBN..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.text }]}
          />
          {keyword.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setKeyword('')
                void fetchBooks(0, false, '', selectedCategoryId)
              }}
            >
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          onPress={handleSearchSubmit}
          style={[styles.searchBtn, { backgroundColor: theme.primary }]}
        >
          <Text style={styles.searchBtnText}>Tìm</Text>
        </TouchableOpacity>
      </View>

      {/* Bộ lọc thể loại */}
      {categories.length > 0 && (
        <View
          style={[
            styles.categoryBar,
            { backgroundColor: theme.surface, borderBottomColor: theme.border },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
          >
            <TouchableOpacity
              onPress={() => handleSelectCategory(null)}
              style={[
                styles.catChip,
                {
                  borderColor:
                    selectedCategoryId === null ? theme.primary : theme.border,
                  backgroundColor:
                    selectedCategoryId === null
                      ? theme.primarySoft
                      : theme.surfaceAlt,
                },
              ]}
            >
              <Text
                style={[
                  styles.catChipText,
                  {
                    color:
                      selectedCategoryId === null
                        ? theme.primary
                        : theme.textSecondary,
                  },
                ]}
              >
                Tất cả
              </Text>
            </TouchableOpacity>

            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => handleSelectCategory(cat.id)}
                  style={[
                    styles.catChip,
                    {
                      borderColor: active ? theme.primary : theme.border,
                      backgroundColor: active
                        ? theme.primarySoft
                        : theme.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      { color: active ? theme.primary : theme.textSecondary },
                    ]}
                  >
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </ScrollView>
        </View>
      )}

      {/* Danh sách đầu sách */}
      <ScrollView
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.primary}
          />
        }
      >
        {errorText && (
          <View
            style={[
              styles.errorBox,
              {
                backgroundColor: theme.dangerSoft,
                borderColor: theme.dangerBorder,
              },
            ]}
          >
            <Text style={[styles.errorText, { color: theme.danger }]}>
              {errorText}
            </Text>
          </View>
        )}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={[styles.centerText, { color: theme.textSecondary }]}>
              Đang tải danh mục sách...
            </Text>
          </View>
        ) : books.length === 0 ? (
          <View style={styles.centerBox}>
            <Ionicons
              name="book-outline"
              size={34}
              color={theme.textMuted}
            />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              Không tìm thấy đầu sách nào
            </Text>
            <Text style={[styles.centerText, { color: theme.textSecondary }]}>
              Hãy thử từ khóa khác hoặc chuyển sang tab Chụp & AI để thêm sách
              mới.
            </Text>
          </View>
        ) : (
          <>
            {books.map((book) => {
              const available = book.availableCopies > 0
              return (
                <TouchableOpacity
                  key={book.id}
                  onPress={() => void openBookDetail(book)}
                  style={[
                    styles.bookCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.bookCardHeader}>
                    <Text
                      style={[styles.bookTitle, { color: theme.text }]}
                      numberOfLines={2}
                    >
                      {book.title}
                    </Text>
                    <View
                      style={[
                        styles.availBadge,
                        {
                          backgroundColor: available
                            ? theme.primarySoft
                            : theme.warningSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.availBadgeText,
                          {
                            color: available ? theme.primary : theme.warning,
                          },
                        ]}
                      >
                        {book.availableCopies}/{book.totalCopies}
                      </Text>
                    </View>
                  </View>

                  {book.authors.length > 0 && (
                    <Text
                      style={[
                        styles.bookAuthors,
                        { color: theme.textSecondary },
                      ]}
                      numberOfLines={1}
                    >
                      {book.authors.map((a) => a.name).join(', ')}
                    </Text>
                  )}

                  <View style={styles.bookMetaRow}>
                    {book.category?.name && (
                      <View
                        style={[
                          styles.metaPill,
                          { backgroundColor: theme.surfaceAlt },
                        ]}
                      >
                        <Text
                          style={[
                            styles.metaPillText,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {book.category.name}
                        </Text>
                      </View>
                    )}
                    {book.shelfLocation && (
                      <Text
                        style={[styles.metaText, { color: theme.textMuted }]}
                      >
                        Kệ: {book.shelfLocation}
                      </Text>
                    )}
                    {book.isbn && (
                      <Text
                        style={[styles.metaText, { color: theme.textMuted }]}
                      >
                        ISBN: {book.isbn}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>
              )
            })}

            {hasMore && (
              <TouchableOpacity
                onPress={() =>
                  void fetchBooks(page + 1, true, keyword, selectedCategoryId)
                }
                disabled={loadingMore}
                style={[
                  styles.loadMoreBtn,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              >
                {loadingMore ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Text
                    style={[styles.loadMoreText, { color: theme.primary }]}
                  >
                    Tải thêm đầu sách
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>

      {/* Modal chi tiết đầu sách & bản sao */}
      <Modal
        visible={activeBook !== null}
        animationType="slide"
        onRequestClose={() => setActiveBook(null)}
      >
        <SafeAreaView
          style={[styles.modalSafe, { backgroundColor: theme.background }]}
        >
          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: theme.surface,
                borderBottomColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.modalHeaderTitle, { color: theme.text }]}>
              Chi tiết đầu sách
            </Text>
            <TouchableOpacity
              onPress={() => setActiveBook(null)}
              style={styles.modalCloseBtn}
            >
              <Ionicons name="close" size={22} color={theme.text} />
            </TouchableOpacity>
          </View>

          {activeBook && (
            <ScrollView contentContainerStyle={styles.modalContent}>
              <View
                style={[
                  styles.detailCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text style={[styles.detailTitle, { color: theme.text }]}>
                  {activeBook.title}
                </Text>
                <Text
                  style={[
                    styles.detailMeta,
                    { color: theme.textSecondary },
                  ]}
                >
                  Tác giả:{' '}
                  {activeBook.authors.length > 0
                    ? activeBook.authors.map((a) => a.name).join(', ')
                    : '—'}
                </Text>
                <Text
                  style={[
                    styles.detailMeta,
                    { color: theme.textSecondary },
                  ]}
                >
                  ISBN: {activeBook.isbn || '—'} · Năm XB:{' '}
                  {activeBook.publishYear || '—'}
                </Text>
                <Text
                  style={[
                    styles.detailMeta,
                    { color: theme.textSecondary },
                  ]}
                >
                  Thể loại: {activeBook.category?.name || '—'} · Vị trí kệ:{' '}
                  {activeBook.shelfLocation || '—'}
                </Text>
                {activeBook.description ? (
                  <Text
                    style={[
                      styles.detailDesc,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {activeBook.description}
                  </Text>
                ) : null}

                {!isStaff && activeBook.availableCopies > 0 && (
                  <TouchableOpacity
                    disabled={requestingBorrow}
                    onPress={async () => {
                      setRequestingBorrow(true)
                      try {
                        const res = await apiRequest<{ loanCode: string }>(
                          '/circulation/self-borrow',
                          {
                            method: 'POST',
                            body: JSON.stringify({ bookId: activeBook.id }),
                          }
                        )
                        Alert.alert(
                          'Đã gửi yêu cầu mượn',
                          `Phiếu ${res.loanCode} đã được tạo. Vui lòng chờ quản trị viên xác nhận và điền hạn trả.`
                        )
                        setActiveBook(null)
                        void fetchBooks(0, false, keyword, selectedCategoryId)
                      } catch (err) {
                        Alert.alert(
                          'Không thể gửi yêu cầu',
                          err instanceof Error ? err.message : 'Vui lòng thử lại sau.'
                        )
                      } finally {
                        setRequestingBorrow(false)
                      }
                    }}
                    style={[
                      styles.addCopyBtn,
                      {
                        backgroundColor: theme.primary,
                        marginTop: 12,
                        alignSelf: 'stretch',
                        alignItems: 'center',
                      },
                    ]}
                  >
                    {requestingBorrow ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.addCopyBtnText}>
                        Yêu cầu mượn sách ({activeBook.availableCopies} bản sẵn sàng)
                      </Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>

              {isStaff && (
                <View
                  style={[
                    styles.detailCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.sectionHeaderText, { color: theme.text }]}
                  >
                    Thêm bản sao nhanh
                  </Text>
                  <View style={styles.addCopyRow}>
                    <TextInput
                      value={newBarcode}
                      onChangeText={setNewBarcode}
                      placeholder="Mã vạch bản sao"
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.barcodeInput,
                        {
                          color: theme.text,
                          backgroundColor: theme.surfaceAlt,
                          borderColor: theme.border,
                        },
                      ]}
                    />
                    <TouchableOpacity
                      onPress={() => void handleAddCopy()}
                      disabled={addingCopy || !newBarcode.trim()}
                      style={[
                        styles.addCopyBtn,
                        { backgroundColor: theme.primary },
                      ]}
                    >
                      {addingCopy ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.addCopyBtnText}>Thêm</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              <View
                style={[
                  styles.detailCard,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Text
                  style={[styles.sectionHeaderText, { color: theme.text }]}
                >
                  Danh sách bản sao ({bookCopies.length})
                </Text>

                {loadingCopies ? (
                  <ActivityIndicator
                    size="small"
                    color={theme.primary}
                    style={{ marginVertical: 12 }}
                  />
                ) : bookCopies.length === 0 ? (
                  <Text
                    style={[
                      styles.detailMeta,
                      { color: theme.textSecondary },
                    ]}
                  >
                    Chưa có bản sao nào trong kho.
                  </Text>
                ) : (
                  bookCopies.map((copy) => {
                    const statusInfo = COPY_STATUS_LABELS[copy.status]
                    return (
                      <View
                        key={copy.id}
                        style={[
                          styles.copyRow,
                          { borderTopColor: theme.border },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.copyBarcode, { color: theme.text }]}
                          >
                            {copy.barcode}
                          </Text>
                          {copy.conditionNote ? (
                            <Text
                              style={[
                                styles.copyNote,
                                { color: theme.textSecondary },
                              ]}
                            >
                              {copy.conditionNote}
                            </Text>
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.copyStatus,
                            { color: statusInfo.color },
                          ]}
                        >
                          {statusInfo.label}
                        </Text>
                      </View>
                    )
                  })
                )}
              </View>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  searchInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  searchBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  categoryBar: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
  categoryScroll: {
    paddingHorizontal: 14,
    gap: 8,
  },
  catChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  listContent: {
    padding: 14,
    gap: 10,
    paddingBottom: 28,
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  centerText: {
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  bookCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
    gap: 6,
  },
  bookCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  bookTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  availBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  availBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  bookAuthors: {
    fontSize: 13,
  },
  bookMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  metaPill: {
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  metaText: {
    fontSize: 12,
  },
  loadMoreBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalSafe: {
    flex: 1,
  },
  modalHeader: {
    height: 54,
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalContent: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  detailCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  detailTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  detailMeta: {
    fontSize: 13,
    lineHeight: 19,
  },
  detailDesc: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  sectionHeaderText: {
    fontSize: 14,
    fontWeight: '700',
  },
  addCopyRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  barcodeInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 40,
    fontSize: 14,
  },
  addCopyBtn: {
    borderRadius: 8,
    paddingHorizontal: 16,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCopyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    marginTop: 4,
  },
  copyBarcode: {
    fontSize: 14,
    fontWeight: '700',
  },
  copyNote: {
    fontSize: 12,
    marginTop: 2,
  },
  copyStatus: {
    fontSize: 12,
    fontWeight: '700',
  },
})
