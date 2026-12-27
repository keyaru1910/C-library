import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { useAuth } from '../context/AuthContext'
import { apiRequest } from '../services/apiClient'
import { LOAN_STATUS_LABELS, useTheme } from '../theme/ThemeContext'
import type { Loan, LoanItem, PageResponse } from '../types/library'

function getDefaultDueDate(days = 14): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * Màn hình Mượn & Trả sách trên Mobile:
 * - Bạn đọc: theo dõi yêu cầu mượn, sách đang mượn và bấm yêu cầu trả sách.
 * - Admin/Thủ thư: xác nhận cho mượn (điền ngày trả), từ chối yêu cầu hoặc xác nhận đã trả.
 */
export function LoansScreen() {
  const { isStaff } = useAuth()
  const { theme } = useTheme()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [errorText, setErrorText] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  // State cho bạn đọc
  const [myLoans, setMyLoans] = useState<LoanItem[]>([])

  // State cho Admin/Thủ thư
  const [pendingRequests, setPendingRequests] = useState<LoanItem[]>([])
  const [recentLoans, setRecentLoans] = useState<Loan[]>([])
  const [dueDatesByItemId, setDueDatesByItemId] = useState<Record<number, string>>({})

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      setErrorText(null)

      try {
        if (isStaff) {
          const [reqs, loansPage] = await Promise.all([
            apiRequest<LoanItem[]>('/circulation/requests'),
            apiRequest<PageResponse<Loan>>('/circulation/loans?size=10'),
          ])
          setPendingRequests(reqs)
          setRecentLoans(loansPage.content)
          setDueDatesByItemId((prev) => {
            const next = { ...prev }
            for (const req of reqs) {
              if (req.status === 'PENDING_BORROW' && !next[req.id]) {
                next[req.id] = getDefaultDueDate(14)
              }
            }
            return next
          })
        } else {
          const res = await apiRequest<PageResponse<LoanItem>>(
            '/portal/loans?size=30'
          )
          setMyLoans(res.content)
        }
      } catch (err) {
        setErrorText(
          err instanceof Error
            ? err.message
            : 'Không tải được dữ liệu mượn/trả.'
        )
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [isStaff]
  )

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleRequestReturn = async (item: LoanItem) => {
    setBusyId(item.id)
    try {
      await apiRequest(`/portal/loans/${item.id}/return-request`, {
        method: 'POST',
      })
      Alert.alert(
        'Đã gửi yêu cầu trả',
        `Đã gửi yêu cầu trả sách "${item.bookTitle}". Vui lòng chờ quản trị viên xác nhận đã trả.`
      )
      await loadData(true)
    } catch (err) {
      Alert.alert(
        'Lỗi',
        err instanceof Error ? err.message : 'Không thể gửi yêu cầu trả sách.'
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleApproveBorrow = async (item: LoanItem) => {
    const dueDate = (dueDatesByItemId[item.id] || getDefaultDueDate(14)).trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      Alert.alert('Ngày không hợp lệ', 'Vui lòng nhập hạn trả theo định dạng YYYY-MM-DD (VD: 2026-05-15).')
      return
    }
    setBusyId(item.id)
    try {
      await apiRequest(
        `/circulation/loans/${item.loanId}/items/${item.id}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({ dueDate }),
        }
      )
      Alert.alert(
        'Đã xác nhận cho mượn',
        `Đã duyệt mượn "${item.bookTitle}" với hạn trả ${dueDate}.`
      )
      await loadData(true)
    } catch (err) {
      Alert.alert(
        'Lỗi',
        err instanceof Error ? err.message : 'Xác nhận cho mượn thất bại.'
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleRejectBorrow = async (item: LoanItem) => {
    setBusyId(item.id)
    try {
      await apiRequest(
        `/circulation/loans/${item.loanId}/items/${item.id}/reject`,
        { method: 'POST' }
      )
      Alert.alert('Đã từ chối', `Đã từ chối yêu cầu mượn "${item.bookTitle}".`)
      await loadData(true)
    } catch (err) {
      Alert.alert(
        'Lỗi',
        err instanceof Error ? err.message : 'Từ chối yêu cầu thất bại.'
      )
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmReturn = async (loanId: number, itemId: number, title: string) => {
    setBusyId(itemId)
    try {
      await apiRequest(`/circulation/loans/${loanId}/items/${itemId}/return`, {
        method: 'POST',
      })
      Alert.alert('Đã xác nhận trả', `Đã xác nhận trả sách "${title}".`)
      await loadData(true)
    } catch (err) {
      Alert.alert(
        'Lỗi',
        err instanceof Error ? err.message : 'Xác nhận trả sách thất bại.'
      )
    } finally {
      setBusyId(null)
    }
  }

  const renderStatusBadge = (status: LoanItem['status']) => {
    const info = LOAN_STATUS_LABELS[status] ?? {
      label: status,
      color: theme.textSecondary,
    }
    return (
      <View
        style={[
          styles.badge,
          { backgroundColor: `${info.color}18`, borderColor: `${info.color}44` },
        ]}
      >
        <Text style={[styles.badgeText, { color: info.color }]}>
          {info.label}
        </Text>
      </View>
    )
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadData(true)}
          tintColor={theme.primary}
        />
      }
    >
      {errorText && (
        <View
          style={[
            styles.errorBox,
            { backgroundColor: theme.dangerSoft, borderColor: theme.danger },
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
        </View>
      ) : isStaff ? (
        <>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Yêu cầu chờ xác nhận ({pendingRequests.length})
          </Text>

          {pendingRequests.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Không có yêu cầu mượn/trả nào đang chờ duyệt.
              </Text>
            </View>
          ) : (
            pendingRequests.map((req) => (
              <View
                key={req.id}
                style={[
                  styles.card,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <View style={styles.cardTopRow}>
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {req.bookTitle}
                  </Text>
                  {renderStatusBadge(req.status)}
                </View>

                <Text style={[styles.meta, { color: theme.textSecondary }]}>
                  Bạn đọc: {req.readerName || '—'} ({req.readerCode || '—'})
                </Text>
                <Text style={[styles.meta, { color: theme.textSecondary }]}>
                  Phiếu: {req.loanCode} · Mã vạch: {req.barcode}
                </Text>

                {req.status === 'PENDING_BORROW' ? (
                  <View style={styles.approveBox}>
                    <Text style={[styles.inputLabel, { color: theme.text }]}>
                      Thời gian trả (YYYY-MM-DD):
                    </Text>
                    <TextInput
                      value={dueDatesByItemId[req.id] ?? getDefaultDueDate(14)}
                      onChangeText={(val) =>
                        setDueDatesByItemId((prev) => ({
                          ...prev,
                          [req.id]: val,
                        }))
                      }
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.dateInput,
                        {
                          color: theme.text,
                          backgroundColor: theme.surfaceAlt,
                          borderColor: theme.border,
                        },
                      ]}
                    />
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        disabled={busyId === req.id}
                        onPress={() => void handleApproveBorrow(req)}
                        style={[
                          styles.primaryBtn,
                          { backgroundColor: theme.primary, flex: 1 },
                        ]}
                      >
                        <Text style={styles.primaryBtnText}>
                          {busyId === req.id
                            ? 'Đang xử lý...'
                            : 'Xác nhận cho mượn'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={busyId === req.id}
                        onPress={() => void handleRejectBorrow(req)}
                        style={[
                          styles.dangerBtn,
                          {
                            backgroundColor: theme.dangerSoft,
                            borderColor: theme.danger,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.dangerBtnText, { color: theme.danger }]}
                        >
                          Từ chối
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={styles.approveBox}>
                    <Text style={[styles.meta, { color: theme.textSecondary }]}>
                      Hạn trả: {req.dueDate || '—'}
                    </Text>
                    <TouchableOpacity
                      disabled={busyId === req.id}
                      onPress={() =>
                        void handleConfirmReturn(
                          req.loanId,
                          req.id,
                          req.bookTitle
                        )
                      }
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: '#1D4ED8' },
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>
                        {busyId === req.id
                          ? 'Đang xử lý...'
                          : 'Xác nhận đã trả'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}

          <Text
            style={[styles.sectionTitle, { color: theme.text, marginTop: 8 }]}
          >
            Phiếu mượn gần đây
          </Text>
          {recentLoans.flatMap((loan) =>
            loan.items.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.card,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <View style={styles.cardTopRow}>
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {item.bookTitle}
                  </Text>
                  {renderStatusBadge(item.status)}
                </View>
                <Text style={[styles.meta, { color: theme.textSecondary }]}>
                  {loan.readerName} ({loan.readerCode}) · {loan.loanCode}
                </Text>
                <Text style={[styles.meta, { color: theme.textSecondary }]}>
                  Mã vạch: {item.barcode} · Hạn trả:{' '}
                  {item.dueDate ?? 'Chờ duyệt'}
                </Text>
              </View>
            ))
          )}
        </>
      ) : (
        <>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            Sách mượn & Yêu cầu của tôi ({myLoans.length})
          </Text>

          {myLoans.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Bạn chưa có yêu cầu hoặc lượt mượn nào. Hãy vào tab Kho sách để
                gửi yêu cầu mượn sách.
              </Text>
            </View>
          ) : (
            myLoans.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.card,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <View style={styles.cardTopRow}>
                  <Text style={[styles.cardTitle, { color: theme.text }]}>
                    {item.bookTitle}
                  </Text>
                  {renderStatusBadge(item.status)}
                </View>

                <Text style={[styles.meta, { color: theme.textSecondary }]}>
                  Phiếu: {item.loanCode} · Mã vạch: {item.barcode}
                </Text>
                <Text style={[styles.meta, { color: theme.textSecondary }]}>
                  Hạn trả: {item.dueDate ?? 'Chờ quản trị viên điền'}
                </Text>

                {(item.status === 'BORROWED' || item.status === 'OVERDUE') && (
                  <TouchableOpacity
                    disabled={busyId === item.id}
                    onPress={() => void handleRequestReturn(item)}
                    style={[
                      styles.primaryBtn,
                      { backgroundColor: '#1D4ED8', marginTop: 8 },
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>
                      {busyId === item.id
                        ? 'Đang gửi yêu cầu...'
                        : 'Bấm trả sách'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}
        </>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
    paddingBottom: 32,
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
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
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  badge: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  meta: {
    fontSize: 13,
  },
  approveBox: {
    marginTop: 6,
    gap: 8,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  dangerBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
})
