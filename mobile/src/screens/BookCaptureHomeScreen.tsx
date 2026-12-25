import { useEffect, useRef, useState, type ComponentRef } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import {
  BookCameraModal,
  type CaptureSide,
} from '../components/BookCameraModal'
import { useAuth } from '../context/AuthContext'
import { apiRequest, uploadMultipartFiles } from '../services/apiClient'
import { addScanHistoryItem } from '../services/scanHistory'
import { useTheme } from '../theme/ThemeContext'
import type {
  BookCopy,
  BookImageAnalysisResponse,
  CatalogBook,
  CategoryDto,
  CopyStatus,
  PageResponse,
} from '../types/library'

import * as ImagePicker from 'expo-image-picker'
export type CaptureMode = 'search' | 'create'

export interface BookCaptureHomeScreenProps {
  initialMode?: CaptureMode
  modeTrigger?: number
  onActivityRecorded?: () => void
}

const COPY_STATUS_LABELS: Record<CopyStatus, { label: string; color: string }> = {
  AVAILABLE: { label: 'Sẵn sàng', color: '#007A55' },
  BORROWED: { label: 'Đang mượn', color: '#D97706' },
  RESERVED: { label: 'Đã đặt trước', color: '#2563EB' },
  LOST: { label: 'Bị mất', color: '#DC2626' },
  DAMAGED: { label: 'Hư hỏng', color: '#DC2626' },
  RETIRED: { label: 'Ngừng lưu hành', color: '#6B7280' },
}

function generateCopyBarcode(isbn: string): string {
  const suffix = String(Date.now()).slice(-5)
  const shortIsbn = isbn.replace(/[^0-9A-Za-z]/g, '').slice(-4) || 'BOOK'
  return `BC-${shortIsbn}-${suffix}`
}

/**
 * Màn hình chính của app điện thoại: chuyên chụp ảnh bìa sách 1 mặt (tìm sách) và 2 mặt (thêm sách).
 */
export function BookCaptureHomeScreen({
  initialMode,
  modeTrigger,
  onActivityRecorded,
}: BookCaptureHomeScreenProps) {
  const { isStaff } = useAuth()
  const { theme } = useTheme()

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null)
  const [mode, setMode] = useState<CaptureMode>(initialMode ?? 'search')
  const [frontUri, setFrontUri] = useState<string | null>(null)
  const [backUri, setBackUri] = useState<string | null>(null)

  const [cameraVisible, setCameraVisible] = useState(false)
  const [cameraInitialSide, setCameraInitialSide] =
    useState<CaptureSide>('front')

  const [analyzing, setAnalyzing] = useState(false)
  const [savingBook, setSavingBook] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  // Kết quả AI phân tích
  const [analysisResult, setAnalysisResult] =
    useState<BookImageAnalysisResponse | null>(null)
  const [selectedBook, setSelectedBook] = useState<CatalogBook | null>(null)
  const [bookCopies, setBookCopies] = useState<BookCopy[]>([])
  const [manualCreateOpen, setManualCreateOpen] = useState(false)

  // Dữ liệu biểu mẫu thêm sách mới (chế độ 2 mặt)
  const [categories, setCategories] = useState<CategoryDto[]>([])
  const [titleInput, setTitleInput] = useState('')
  const [isbnInput, setIsbnInput] = useState('')
  const [publishYearInput, setPublishYearInput] = useState('')
  const [shelfLocationInput, setShelfLocationInput] = useState('')
  const [descriptionInput, setDescriptionInput] = useState('')
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    null
  )
  const [copyBarcodeInput, setCopyBarcodeInput] = useState('')

  useEffect(() => {
    apiRequest<CategoryDto[]>('/catalog/categories')
      .then((list) => setCategories(list))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (initialMode && (isStaff || initialMode === 'search')) {
      setMode(initialMode)
      if (initialMode === 'search') {
        setBackUri(null)
      }
    }
  }, [initialMode, modeTrigger, isStaff])

  const resetResults = () => {
    setFeedback(null)
    setAnalysisResult(null)
    setSelectedBook(null)
    setBookCopies([])
    setManualCreateOpen(false)
  }

  /**
   * Đưa màn hình Thêm sách về trạng thái ban đầu (chưa có ảnh) sau khi lưu thành công.
   */
  const resetCreateFormAfterSave = (successMessage: string) => {
    setFrontUri(null)
    setBackUri(null)
    setAnalysisResult(null)
    setSelectedBook(null)
    setBookCopies([])
    setManualCreateOpen(false)
    setTitleInput('')
    setIsbnInput('')
    setPublishYearInput('')
    setShelfLocationInput('')
    setDescriptionInput('')
    setSelectedCategoryId(null)
    setCopyBarcodeInput('')
    setMode('create')
    setFeedback({ type: 'ok', text: successMessage })
    scrollViewRef.current?.scrollTo({ y: 0, animated: true })
    Alert.alert('Đã lưu thành công', successMessage)
  }

  const handleSwitchMode = (nextMode: CaptureMode) => {
    setMode(nextMode)
    resetResults()
    if (nextMode === 'search') {
      setBackUri(null)
    }
  }

  const openCameraFor = (side: CaptureSide) => {
    setCameraInitialSide(side)
    setCameraVisible(true)
  }

  const handlePickFromGallery = async (side: CaptureSide) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      Alert.alert(
        'Thiếu quyền Thư viện',
        'Vui lòng cấp quyền truy cập Thư viện ảnh để chọn ảnh bìa sách.'
      )
      return
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    })

    if (result.canceled || !result.assets?.[0]?.uri) return
    const uri = result.assets[0].uri
    if (side === 'front') {
      setFrontUri(uri)
    } else {
      setBackUri(uri)
    }
  }

  const loadBookCopies = async (book: CatalogBook) => {
    setSelectedBook(book)
    const page = await apiRequest<PageResponse<BookCopy>>(
      `/copies?bookId=${book.id}&size=20`
    ).catch(() => null)
    setBookCopies(page?.content ?? [])
  }

  const analyzePhotos = async (
    targetFrontUri: string,
    targetBackUri?: string | null
  ) => {
    if (analyzing) return
    setAnalyzing(true)
    resetResults()

    try {
      const files = [
        {
          fieldName: 'frontImage',
          uri: targetFrontUri,
          fileName: 'book-front.jpg',
          mimeType: 'image/jpeg',
        },
      ]

      if (mode === 'create' && targetBackUri) {
        files.push({
          fieldName: 'backImage',
          uri: targetBackUri,
          fileName: 'book-back.jpg',
          mimeType: 'image/jpeg',
        })
      }

      const result = await uploadMultipartFiles<BookImageAnalysisResponse>(
        '/catalog/analyze-images',
        files
      )

      setAnalysisResult(result)
      const providerLabel = result.provider === 'OPENAI' ? 'GPT' : 'Gemini'

      if (mode === 'search') {
        if (result.matchedBooks.length > 0) {
          await loadBookCopies(result.matchedBooks[0])
          await addScanHistoryItem({
            type: 'search',
            title: result.matchedBooks[0].title,
            subtitle: `Tìm thấy ${result.matchedBooks.length} đầu sách khớp (${providerLabel})`,
          })
          onActivityRecorded?.()
          setFeedback({
            type: 'ok',
            text: `[${providerLabel}] Tìm thấy ${result.matchedBooks.length} đầu sách khớp: "${result.matchedBooks[0].title}"`,
          })
        } else {
          if (result.title) {
            await addScanHistoryItem({
              type: 'search',
              title: result.title,
              subtitle: `AI đọc được nhưng chưa có trong kho (${providerLabel})`,
            })
            onActivityRecorded?.()
          }
          setFeedback({
            type: result.title ? 'ok' : 'err',
            text: result.title
              ? `[${providerLabel}] Đọc được "${result.title}" nhưng chưa có trong kho.`
              : `[${providerLabel}] Không đọc rõ tên sách từ ảnh. Hãy thử chụp lại gần hơn.`,
          })
        }
        return
      }

      // Chế độ thêm sách (2 mặt)
      const matched = result.matchedBooks[0] ?? null
      const normalizedIsbn = result.isbn ?? ''
      setTitleInput(result.title ?? '')
      setIsbnInput(normalizedIsbn)
      setPublishYearInput(result.publishYear ? String(result.publishYear) : '')
      setDescriptionInput(result.description ?? '')
      setShelfLocationInput('')
      setSelectedCategoryId(null)
      setCopyBarcodeInput(generateCopyBarcode(normalizedIsbn || 'BOOK'))

      if (matched) {
        await loadBookCopies(matched)
        setFeedback({
          type: 'ok',
          text: `[${providerLabel}] Sách "${matched.title}" đã có trong kho. Bạn có thể thêm bản sao mới.`,
        })
      } else {
        setFeedback({
          type: 'ok',
          text: `[${providerLabel}] Đã trích xuất thông tin sách. Kiểm tra và bấm Lưu bên dưới.`,
        })
      }
    } catch (err) {
      const rawMessage =
        err instanceof Error ? err.message : 'Không thể phân tích ảnh bìa sách.'
      const friendlyMessage =
        rawMessage.includes('503') || rawMessage.includes('UNAVAILABLE')
          ? 'Dịch vụ AI (Gemini) đang quá tải tạm thời. Bạn hãy bấm thử lại sau vài giây hoặc bấm "Nhập thông tin thủ công" bên dưới.'
          : rawMessage
      setFeedback({ type: 'err', text: friendlyMessage })
    } finally {
      setAnalyzing(false)
    }
  }

  const handleCapturedFromModal = (
    capturedFrontUri: string,
    capturedBackUri?: string | null
  ) => {
    setCameraVisible(false)
    setFrontUri(capturedFrontUri)
    if (mode === 'create') {
      setBackUri(capturedBackUri ?? null)
    }
    void analyzePhotos(capturedFrontUri, capturedBackUri)
  }

  const handleSaveNewBookAndCopy = async () => {
    if (!titleInput.trim() || !copyBarcodeInput.trim() || savingBook) {
      Alert.alert(
        'Thiếu thông tin',
        'Vui lòng nhập Tên sách và Mã vạch bản sao.'
      )
      return
    }

    setSavingBook(true)
    setFeedback(null)

    try {
      const createdBook = await apiRequest<CatalogBook>('/catalog/books', {
        method: 'POST',
        body: JSON.stringify({
          isbn: isbnInput.trim() || null,
          title: titleInput.trim(),
          description: descriptionInput.trim() || null,
          categoryId: selectedCategoryId,
          publishYear: publishYearInput ? Number(publishYearInput) : null,
          shelfLocation: shelfLocationInput.trim() || null,
          authorIds: [],
          archived: false,
        }),
      })

      const createdCopy = await apiRequest<BookCopy>('/copies', {
        method: 'POST',
        body: JSON.stringify({
          bookId: createdBook.id,
          barcode: copyBarcodeInput.trim(),
        }),
      })

      await addScanHistoryItem({
        type: 'create',
        title: createdBook.title,
        subtitle: `Tạo mới & bản sao ${createdCopy.barcode}`,
      })
      onActivityRecorded?.()

      resetCreateFormAfterSave(
        `Đã lưu đầu sách "${createdBook.title}" và bản sao ${createdCopy.barcode} vào kho chung.`
      )
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể tạo đầu sách mới.'
      setFeedback({ type: 'err', text: message })
    } finally {
      setSavingBook(false)
    }
  }

  const handleAddCopyForExistingBook = async () => {
    if (!selectedBook || !copyBarcodeInput.trim() || savingBook) return
    setSavingBook(true)
    setFeedback(null)

    try {
      const created = await apiRequest<BookCopy>('/copies', {
        method: 'POST',
        body: JSON.stringify({
          bookId: selectedBook.id,
          barcode: copyBarcodeInput.trim(),
        }),
      })
      await addScanHistoryItem({
        type: 'add_copy',
        title: created.bookTitle,
        subtitle: `Thêm bản sao ${created.barcode}`,
      })
      onActivityRecorded?.()

      resetCreateFormAfterSave(
        `Đã thêm bản sao ${created.barcode} cho "${created.bookTitle}" vào kho chung.`
      )
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể thêm bản sao.'
      setFeedback({ type: 'err', text: message })
    } finally {
      setSavingBook(false)
    }
  }

  const currentStep = analyzing
    ? 2
    : analysisResult || manualCreateOpen
      ? 3
      : frontUri
        ? 2
        : 1

  return (
    <View style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <ScrollView
        ref={scrollViewRef}
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Thanh tiến trình 3 bước */}
        <View
          style={[
            styles.stepBar,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          {[
            { num: 1, label: 'Chọn ảnh' },
            { num: 2, label: 'AI nhận diện' },
            { num: 3, label: 'Kết quả' },
          ].map((step) => {
            const active = currentStep >= step.num
            return (
              <View key={step.num} style={styles.stepItem}>
                <View
                  style={[
                    styles.stepCircle,
                    {
                      backgroundColor: active
                        ? theme.primary
                        : theme.surfaceAlt,
                      borderColor: active ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.stepNumText,
                      { color: active ? '#FFFFFF' : theme.textMuted },
                    ]}
                  >
                    {step.num}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    { color: active ? theme.text : theme.textMuted },
                  ]}
                >
                  {step.label}
                </Text>
              </View>
            )
          })}
        </View>

        {/* Thanh chọn chế độ chụp */}
        <View style={styles.modeSwitch}>
          <TouchableOpacity
            onPress={() => handleSwitchMode('search')}
            style={[
              styles.modeTab,
              mode === 'search' && styles.modeTabActive,
            ]}
          >
            <Ionicons
              name="search"
              size={16}
              color={mode === 'search' ? '#FFFFFF' : '#5B6472'}
            />
            <Text
              style={[
                styles.modeTabText,
                mode === 'search' && styles.modeTabTextActive,
              ]}
            >
              Tìm sách (1 mặt)
            </Text>
          </TouchableOpacity>

          {isStaff && (
            <TouchableOpacity
              onPress={() => handleSwitchMode('create')}
              style={[
                styles.modeTab,
                mode === 'create' && styles.modeTabActive,
              ]}
            >
              <Ionicons
                name="add-circle-outline"
                size={16}
                color={mode === 'create' ? '#FFFFFF' : '#5B6472'}
              />
              <Text
                style={[
                  styles.modeTabText,
                  mode === 'create' && styles.modeTabTextActive,
                ]}
              >
                Thêm sách (2 mặt)
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Nút mở Camera toàn màn hình lớn, dễ bấm một tay */}
        <TouchableOpacity
          onPress={() => openCameraFor('front')}
          disabled={analyzing}
          style={styles.primaryCameraBtn}
          activeOpacity={0.85}
        >
          <Ionicons name="camera" size={24} color="#FFFFFF" />
          <Text style={styles.primaryCameraBtnText}>
            {mode === 'search'
              ? 'Chụp bìa sách để tìm nhanh'
              : 'Chụp 2 mặt bìa sách'}
          </Text>
        </TouchableOpacity>

        {/* Khung xem trước ảnh Mặt trước & Mặt sau */}
        <View style={styles.slotsRow}>
          <View style={styles.slotCard}>
            <View style={styles.slotHeader}>
              <Text style={styles.slotTitle}>Mặt trước</Text>
              {frontUri && (
                <TouchableOpacity onPress={() => setFrontUri(null)}>
                  <Text style={styles.clearText}>Xóa</Text>
                </TouchableOpacity>
              )}
            </View>
            {frontUri ? (
              <Image
                source={{ uri: frontUri }}
                style={styles.slotPreview}
                resizeMode="cover"
              />
            ) : (
              <TouchableOpacity
                onPress={() => openCameraFor('front')}
                style={styles.slotEmpty}
              >
                <Ionicons name="camera-outline" size={26} color="#007A55" />
                <Text style={styles.slotEmptyText}>Chụp bìa trước</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() => void handlePickFromGallery('front')}
              style={styles.galleryBtn}
            >
              <Ionicons name="images-outline" size={14} color="#111827" />
              <Text style={styles.galleryBtnText}>Chọn ảnh</Text>
            </TouchableOpacity>
          </View>

          {mode === 'create' && (
            <View style={styles.slotCard}>
              <View style={styles.slotHeader}>
                <Text style={styles.slotTitle}>Mặt sau</Text>
                {backUri && (
                  <TouchableOpacity onPress={() => setBackUri(null)}>
                    <Text style={styles.clearText}>Xóa</Text>
                  </TouchableOpacity>
                )}
              </View>
              {backUri ? (
                <Image
                  source={{ uri: backUri }}
                  style={styles.slotPreview}
                  resizeMode="cover"
                />
              ) : (
                <TouchableOpacity
                  onPress={() => openCameraFor('back')}
                  style={styles.slotEmpty}
                >
                  <Ionicons name="camera-outline" size={26} color="#007A55" />
                  <Text style={styles.slotEmptyText}>Chụp bìa sau</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => void handlePickFromGallery('back')}
                style={styles.galleryBtn}
              >
                <Ionicons name="images-outline" size={14} color="#111827" />
                <Text style={styles.galleryBtnText}>Chọn ảnh</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Nút phân tích thủ công nếu người dùng chọn ảnh từ thư viện */}
        <TouchableOpacity
          onPress={() => frontUri && void analyzePhotos(frontUri, backUri)}
          disabled={!frontUri || analyzing}
          style={[
            styles.analyzeBtn,
            (!frontUri || analyzing) && styles.disabledBtn,
          ]}
        >
          {analyzing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Ionicons name="sparkles" size={18} color="#FFFFFF" />
          )}
          <Text style={styles.analyzeBtnText}>
            {analyzing
              ? 'AI đang đọc thông tin sách...'
              : mode === 'search'
                ? 'Tìm sách từ ảnh'
                : 'Đọc thông tin sách từ ảnh'}
          </Text>
        </TouchableOpacity>

        {/* Thông báo kết quả */}
        {feedback && (
          <View
            style={[
              styles.feedbackBox,
              feedback.type === 'ok' ? styles.feedbackOk : styles.feedbackErr,
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                feedback.type === 'ok'
                  ? styles.feedbackTextOk
                  : styles.feedbackTextErr,
              ]}
            >
              {feedback.text}
            </Text>
          </View>
        )}

        {/* Kết quả AI đọc được */}
        {analysisResult && (
          <View style={styles.card}>
            <Text style={styles.cardSectionTitle}>Thông tin AI nhận diện</Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Tên sách: </Text>
              {analysisResult.title || '—'}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>Tác giả: </Text>
              {analysisResult.authors.length > 0
                ? analysisResult.authors.join(', ')
                : '—'}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>ISBN: </Text>
              {analysisResult.isbn || '—'}
            </Text>
            <Text style={styles.infoLine}>
              <Text style={styles.infoLabel}>NXB / Năm: </Text>
              {[analysisResult.publisher, analysisResult.publishYear]
                .filter(Boolean)
                .join(' · ') || '—'}
            </Text>
          </View>
        )}

        {/* Danh sách các đầu sách khớp trong kho (chế độ tìm kiếm) */}
        {mode === 'search' &&
          analysisResult &&
          analysisResult.matchedBooks.length > 1 && (
            <View style={styles.card}>
              <Text style={styles.cardSectionTitle}>
                Đầu sách khớp trong kho ({analysisResult.matchedBooks.length})
              </Text>
              {analysisResult.matchedBooks.map((book) => {
                const isSelected = selectedBook?.id === book.id
                return (
                  <TouchableOpacity
                    key={book.id}
                    onPress={() => void loadBookCopies(book)}
                    style={[
                      styles.matchedItem,
                      isSelected && styles.matchedItemActive,
                    ]}
                  >
                    <Text style={styles.matchedTitle}>{book.title}</Text>
                    <Text style={styles.matchedMeta}>
                      Sẵn sàng: {book.availableCopies}/{book.totalCopies}
                      {book.shelfLocation ? ` · Kệ: ${book.shelfLocation}` : ''}
                    </Text>
                  </TouchableOpacity>
                )
              })}
            </View>
          )}

        {/* Chi tiết sách trong kho & danh sách bản sao */}
        {selectedBook && (
          <View style={styles.card}>
            <Text style={styles.bookTitle}>{selectedBook.title}</Text>
            <Text style={styles.bookMeta}>
              Sẵn sàng: {selectedBook.availableCopies}/{selectedBook.totalCopies}
              {selectedBook.shelfLocation
                ? ` · Vị trí kệ: ${selectedBook.shelfLocation}`
                : ''}
              {selectedBook.isbn ? ` · ISBN: ${selectedBook.isbn}` : ''}
            </Text>

            {bookCopies.length > 0 && (
              <View style={styles.copyList}>
                {bookCopies.map((copy) => {
                  const statusMeta = COPY_STATUS_LABELS[copy.status]
                  return (
                    <View key={copy.id} style={styles.copyRow}>
                      <Text style={styles.copyBarcode}>{copy.barcode}</Text>
                      <Text
                        style={[
                          styles.copyStatus,
                          { color: statusMeta?.color ?? '#111827' },
                        ]}
                      >
                        {statusMeta?.label ?? copy.status}
                      </Text>
                    </View>
                  )
                })}
              </View>
            )}

            {mode === 'create' && (
              <View style={styles.addCopyBox}>
                <Text style={styles.label}>Thêm bản sao mới cho sách này</Text>
                <TextInput
                  value={copyBarcodeInput}
                  onChangeText={setCopyBarcodeInput}
                  placeholder="Mã vạch bản sao (VD: BC-1234-56789)"
                  style={styles.input}
                />
                <TouchableOpacity
                  onPress={() => void handleAddCopyForExistingBook()}
                  disabled={savingBook}
                  style={styles.saveBtn}
                >
                  <Text style={styles.saveBtnText}>
                    {savingBook ? 'Đang lưu...' : 'Thêm bản sao'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Nút mở nhanh biểu mẫu nhập thủ công nếu AI đang quá tải */}
        {mode === 'create' && !analysisResult && !selectedBook && !manualCreateOpen && (
          <TouchableOpacity
            onPress={() => {
              setCopyBarcodeInput(generateCopyBarcode(isbnInput || 'BOOK'))
              setManualCreateOpen(true)
            }}
            style={styles.manualToggleBtn}
          >
            <Text style={styles.manualToggleText}>
              Hoặc nhập thông tin sách thủ công
            </Text>
          </TouchableOpacity>
        )}

        {/* Biểu mẫu tạo đầu sách mới khi AI đọc xong hoặc người dùng chọn nhập thủ công */}
        {mode === 'create' && (analysisResult || manualCreateOpen) && !selectedBook && (
          <View style={styles.card}>
            <Text style={styles.cardSectionTitle}>
              Tạo đầu sách mới vào kho
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Tên sách *</Text>
              <TextInput
                value={titleInput}
                onChangeText={setTitleInput}
                placeholder="Nhập tên sách"
                style={styles.input}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Mã ISBN</Text>
              <TextInput
                value={isbnInput}
                onChangeText={setIsbnInput}
                placeholder="VD: 978604..."
                style={styles.input}
              />
            </View>

            <View style={styles.twoCol}>
              <View style={[styles.fieldGroup, styles.flexOne]}>
                <Text style={styles.label}>Năm xuất bản</Text>
                <TextInput
                  value={publishYearInput}
                  onChangeText={setPublishYearInput}
                  keyboardType="numeric"
                  placeholder="2024"
                  style={styles.input}
                />
              </View>
              <View style={[styles.fieldGroup, styles.flexOne]}>
                <Text style={styles.label}>Vị trí kệ</Text>
                <TextInput
                  value={shelfLocationInput}
                  onChangeText={setShelfLocationInput}
                  placeholder="Kệ A1"
                  style={styles.input}
                />
              </View>
            </View>

            {categories.length > 0 && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Thể loại</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.categoryChips}
                >
                  {categories.map((cat) => {
                    const active = selectedCategoryId === cat.id
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        onPress={() =>
                          setSelectedCategoryId(active ? null : cat.id)
                        }
                        style={[
                          styles.categoryChip,
                          active && styles.categoryChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.categoryChipText,
                            active && styles.categoryChipTextActive,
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

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Mô tả / Tóm tắt</Text>
              <TextInput
                value={descriptionInput}
                onChangeText={setDescriptionInput}
                placeholder="Tóm tắt nội dung sách"
                multiline
                numberOfLines={3}
                style={[styles.input, styles.textArea]}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Mã vạch bản sao đầu tiên *</Text>
              <TextInput
                value={copyBarcodeInput}
                onChangeText={setCopyBarcodeInput}
                placeholder="VD: BC-1234-56789"
                style={styles.input}
              />
            </View>

            <TouchableOpacity
              onPress={() => void handleSaveNewBookAndCopy()}
              disabled={savingBook}
              style={styles.saveBtn}
            >
              {savingBook ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>
                  Lưu đầu sách & Bản sao mới
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Modal Camera toàn màn hình */}
      <BookCameraModal
        visible={cameraVisible}
        mode={mode === 'search' ? 'single' : 'double'}
        initialSide={cameraInitialSide}
        onClose={() => setCameraVisible(false)}
        onPickFromGallery={(side) => void handlePickFromGallery(side)}
        onCapturedComplete={handleCapturedFromModal}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F6F7F8',
  },
  flexOne: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#D9DDE3',
  },
  headerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerLogo: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EBF5F1',
    borderWidth: 1,
    borderColor: '#BFE3D5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#5B6472',
  },
  logoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6F7F8',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 32,
    gap: 12,
  },
  stepBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontSize: 11,
    fontWeight: '700',
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 42,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeTabActive: {
    backgroundColor: '#007A55',
  },
  modeTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#5B6472',
  },
  modeTabTextActive: {
    color: '#FFFFFF',
  },
  primaryCameraBtn: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: '#111827',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  primaryCameraBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  slotsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  slotCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    padding: 10,
    gap: 8,
  },
  slotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  slotTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111827',
  },
  clearText: {
    fontSize: 12,
    color: '#DC2626',
    fontWeight: '600',
  },
  slotPreview: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
  },
  slotEmpty: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F9FAFB',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 8,
  },
  slotEmptyText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    textAlign: 'center',
  },
  galleryBtn: {
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
  },
  galleryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111827',
  },
  analyzeBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#007A55',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  disabledBtn: {
    opacity: 0.45,
  },
  analyzeBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  feedbackBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  feedbackOk: {
    backgroundColor: '#EBF5F1',
    borderColor: '#BFE3D5',
  },
  feedbackErr: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: '600',
  },
  feedbackTextOk: {
    color: '#007A55',
  },
  feedbackTextErr: {
    color: '#DC2626',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    padding: 14,
    gap: 8,
  },
  cardSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 2,
  },
  infoLine: {
    fontSize: 13,
    color: '#111827',
    lineHeight: 19,
  },
  infoLabel: {
    fontWeight: '600',
    color: '#5B6472',
  },
  matchedItem: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    gap: 2,
  },
  matchedItemActive: {
    borderColor: '#007A55',
    backgroundColor: '#EBF5F1',
  },
  matchedTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  matchedMeta: {
    fontSize: 12,
    color: '#5B6472',
  },
  bookTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  bookMeta: {
    fontSize: 12,
    color: '#5B6472',
  },
  copyList: {
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 8,
    gap: 6,
  },
  copyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  copyBarcode: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  copyStatus: {
    fontSize: 12,
    fontWeight: '700',
  },
  addCopyBox: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    gap: 8,
  },
  fieldGroup: {
    gap: 4,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#111827',
  },
  textArea: {
    height: 84,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  categoryChips: {
    gap: 8,
    paddingVertical: 2,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    backgroundColor: '#F9FAFB',
  },
  categoryChipActive: {
    backgroundColor: '#007A55',
    borderColor: '#007A55',
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
  },
  saveBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: '#007A55',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  manualToggleBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  manualToggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#007A55',
    textDecorationLine: 'underline',
  },
})
