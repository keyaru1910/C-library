import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../context/AuthContext'
import { apiRequest, testServerConnection } from '../services/apiClient'
import {
  clearScanHistory,
  getScanHistory,
  type ScanActivityItem,
} from '../services/scanHistory'
import { getRoleLabel, useTheme } from '../theme/ThemeContext'
import type { CatalogBook, CategoryDto, PageResponse } from '../types/library'

export type MobileTabKey = 'home' | 'capture' | 'catalog' | 'loans' | 'settings'
export type CaptureStartMode = 'search' | 'create'

interface HomeDashboardScreenProps {
  onNavigateTab: (tab: MobileTabKey, captureMode?: CaptureStartMode) => void
  refreshSignal: number
}

function formatActivityTime(isoTime: string): string {
  try {
    const date = new Date(isoTime)
    return date.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

/**
 * Màn hình Trang chủ (Tab 1): tổng quan thư viện, thao tác nhanh và lịch sử quét gần đây.
 */
export function HomeDashboardScreen({
  onNavigateTab,
  refreshSignal,
}: HomeDashboardScreenProps) {
  const { user, serverUrl, isStaff } = useAuth()
  const { theme } = useTheme()

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [serverOnline, setServerOnline] = useState<boolean | null>(null)
  const [totalBooks, setTotalBooks] = useState<number | null>(null)
  const [totalCategories, setTotalCategories] = useState<number | null>(null)
  const [history, setHistory] = useState<ScanActivityItem[]>([])

  const loadDashboardData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }

      try {
        const [healthOk, booksPage, categories, recentHistory] =
          await Promise.all([
            testServerConnection(serverUrl)
              .then(() => true)
              .catch(() => false),
            apiRequest<PageResponse<CatalogBook>>('/catalog/books?size=1').catch(
              () => null
            ),
            apiRequest<CategoryDto[]>('/catalog/categories').catch(() => null),
            getScanHistory(),
          ])

        setServerOnline(healthOk)
        setTotalBooks(booksPage ? booksPage.totalElements : null)
        setTotalCategories(categories ? categories.length : null)
        setHistory(recentHistory)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [serverUrl]
  )

  useEffect(() => {
    void loadDashboardData(false)
  }, [loadDashboardData, refreshSignal])

  const handleClearHistory = () => {
    Alert.alert(
      'Xóa lịch sử gần đây',
      'Bạn có chắc muốn xóa toàn bộ lịch sử chụp/quét trên thiết bị này?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            void clearScanHistory().then(() => setHistory([]))
          },
        },
      ]
    )
  }

  const avatarInitial = user?.username ? user.username[0].toUpperCase() : 'U'

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void loadDashboardData(true)}
          tintColor={theme.primary}
        />
      }
    >
      {/* Thẻ chào mừng người dùng */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.heroTopRow}>
          <View style={styles.heroUserRow}>
            <View
              style={[
                styles.avatarBox,
                {
                  backgroundColor: theme.primarySoft,
                  borderColor: theme.primaryBorder,
                },
              ]}
            >
              <Text style={[styles.avatarText, { color: theme.primary }]}>
                {avatarInitial}
              </Text>
            </View>
            <View style={styles.heroUserInfo}>
              <Text style={[styles.greetingText, { color: theme.textSecondary }]}>
                Xin chào,
              </Text>
              <Text style={[styles.usernameText, { color: theme.text }]}>
                {user?.username ?? 'Thủ thư'}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.rolePill,
              {
                backgroundColor: theme.primarySoft,
                borderColor: theme.primaryBorder,
              },
            ]}
          >
            <Text style={[styles.rolePillText, { color: theme.primary }]}>
              {getRoleLabel(user?.role)}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.connectionBanner,
            {
              backgroundColor:
                serverOnline === false ? theme.dangerSoft : theme.surfaceAlt,
              borderColor:
                serverOnline === false ? theme.dangerBorder : theme.border,
            },
          ]}
        >
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor:
                  serverOnline === null
                    ? theme.textMuted
                    : serverOnline
                      ? theme.primary
                      : theme.danger,
              },
            ]}
          />
          <Text
            style={[
              styles.connectionText,
              {
                color:
                  serverOnline === false ? theme.danger : theme.textSecondary,
              },
            ]}
            numberOfLines={1}
          >
            {serverOnline === null
              ? 'Đang kiểm tra kết nối máy chủ...'
              : serverOnline
                ? `Đã kết nối: ${serverUrl}`
                : 'Mất kết nối máy chủ Backend'}
          </Text>
        </View>
      </View>

      {/* Thống kê nhanh */}
      <View style={styles.statsRow}>
        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="library-outline" size={20} color={theme.primary} />
          {loading ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <Text style={[styles.statValue, { color: theme.text }]}>
              {totalBooks ?? '—'}
            </Text>
          )}
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
            Đầu sách
          </Text>
        </View>

        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="pricetags-outline" size={20} color={theme.info} />
          {loading ? (
            <ActivityIndicator size="small" color={theme.info} />
          ) : (
            <Text style={[styles.statValue, { color: theme.text }]}>
              {totalCategories ?? '—'}
            </Text>
          )}
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
            Thể loại
          </Text>
        </View>

        <View
          style={[
            styles.statCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="time-outline" size={20} color={theme.warning} />
          <Text style={[styles.statValue, { color: theme.text }]}>
            {history.length}
          </Text>
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
            Vừa quét
          </Text>
        </View>
      </View>

      {/* Thao tác nhanh */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Thao tác nhanh
        </Text>
      </View>

      <View style={styles.quickGrid}>
        <TouchableOpacity
          onPress={() => onNavigateTab('capture', 'search')}
          style={[
            styles.quickCard,
            styles.quickCardPrimary,
            { backgroundColor: theme.primary },
          ]}
        >
          <View style={styles.quickIconCircleWhite}>
            <Ionicons name="camera" size={22} color="#007A55" />
          </View>
          <Text style={styles.quickCardTitleWhite}>Tìm sách bằng ảnh</Text>
          <Text style={styles.quickCardSubWhite}>
            Chụp bìa trước để kiểm tra kho
          </Text>
        </TouchableOpacity>

        {isStaff && (
          <TouchableOpacity
            onPress={() => onNavigateTab('capture', 'create')}
            style={[
              styles.quickCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View
              style={[
                styles.quickIconCircle,
                { backgroundColor: theme.primarySoft },
              ]}
            >
              <Ionicons name="add-circle" size={22} color={theme.primary} />
            </View>
            <Text style={[styles.quickCardTitle, { color: theme.text }]}>
              Thêm sách
            </Text>
            <Text style={[styles.quickCardSub, { color: theme.textSecondary }]}>
              AI trích xuất & tạo bản sao
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => onNavigateTab('catalog')}
          style={[
            styles.quickCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View
            style={[
              styles.quickIconCircle,
              { backgroundColor: theme.infoSoft },
            ]}
          >
            <Ionicons name="search" size={20} color={theme.info} />
          </View>
          <Text style={[styles.quickCardTitle, { color: theme.text }]}>
            Tra cứu kho sách
          </Text>
          <Text style={[styles.quickCardSub, { color: theme.textSecondary }]}>
            Tìm theo tên, ISBN, thể loại
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onNavigateTab('settings')}
          style={[
            styles.quickCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View
            style={[
              styles.quickIconCircle,
              { backgroundColor: theme.warningSoft },
            ]}
          >
            <Ionicons name="settings-outline" size={20} color={theme.warning} />
          </View>
          <Text style={[styles.quickCardTitle, { color: theme.text }]}>
            Cài đặt & Server
          </Text>
          <Text style={[styles.quickCardSub, { color: theme.textSecondary }]}>
            Giao diện tối, đổi IP Backend
          </Text>
        </TouchableOpacity>
      </View>

      {/* Hoạt động gần đây */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Hoạt động gần đây
        </Text>
        {history.length > 0 && (
          <TouchableOpacity onPress={handleClearHistory}>
            <Text style={[styles.clearLink, { color: theme.danger }]}>
              Xóa lịch sử
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {history.length === 0 ? (
        <View
          style={[
            styles.emptyHistoryBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons
            name="sparkles-outline"
            size={28}
            color={theme.textMuted}
          />
          <Text style={[styles.emptyHistoryTitle, { color: theme.text }]}>
            Chưa có hoạt động nào
          </Text>
          <Text
            style={[styles.emptyHistorySub, { color: theme.textSecondary }]}
          >
            Khi bạn chụp tìm sách hoặc thêm sách mới bằng AI, lịch sử sẽ hiển
            thị tại đây để mở lại nhanh.
          </Text>
        </View>
      ) : (
        <View style={styles.historyList}>
          {history.slice(0, 8).map((item) => {
            const badgeText =
              item.type === 'search'
                ? 'Tìm ảnh'
                : item.type === 'create'
                  ? 'Thêm sách'
                  : 'Thêm bản sao'
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() =>
                  onNavigateTab(
                    'capture',
                    item.type === 'search' ? 'search' : 'create'
                  )
                }
                style={[
                  styles.historyItem,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <View
                  style={[
                    styles.historyIconBox,
                    { backgroundColor: theme.primarySoft },
                  ]}
                >
                  <Ionicons
                    name={
                      item.type === 'search' ? 'scan-outline' : 'book-outline'
                    }
                    size={18}
                    color={theme.primary}
                  />
                </View>
                <View style={styles.historyTextCol}>
                  <Text
                    style={[styles.historyTitle, { color: theme.text }]}
                    numberOfLines={1}
                  >
                    {item.title}
                  </Text>
                  <Text
                    style={[
                      styles.historySub,
                      { color: theme.textSecondary },
                    ]}
                    numberOfLines={1}
                  >
                    {item.subtitle}
                  </Text>
                </View>
                <View style={styles.historyMetaCol}>
                  <Text style={[styles.historyBadge, { color: theme.primary }]}>
                    {badgeText}
                  </Text>
                  <Text
                    style={[styles.historyTime, { color: theme.textMuted }]}
                  >
                    {formatActivityTime(item.timestamp)}
                  </Text>
                </View>
              </TouchableOpacity>
            )
          })}
        </View>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 14,
    paddingBottom: 28,
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
  },
  heroUserInfo: {
    flex: 1,
  },
  greetingText: {
    fontSize: 12,
  },
  usernameText: {
    fontSize: 17,
    fontWeight: '700',
  },
  rolePill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  rolePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  connectionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  connectionText: {
    fontSize: 12,
    flex: 1,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  clearLink: {
    fontSize: 13,
    fontWeight: '600',
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  quickCard: {
    width: '48.4%',
    borderWidth: 1,
    borderRadius: 12,
    padding: 13,
    gap: 6,
  },
  quickCardPrimary: {
    borderWidth: 0,
  },
  quickIconCircleWhite: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  quickIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  quickCardTitleWhite: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  quickCardSubWhite: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.88)',
  },
  quickCardTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  quickCardSub: {
    fontSize: 12,
  },
  emptyHistoryBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  emptyHistoryTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyHistorySub: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  historyList: {
    gap: 8,
  },
  historyItem: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  historyIconBox: {
    width: 36,
    height: 36,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyTextCol: {
    flex: 1,
    gap: 2,
  },
  historyTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  historySub: {
    fontSize: 12,
  },
  historyMetaCol: {
    alignItems: 'flex-end',
    gap: 2,
  },
  historyBadge: {
    fontSize: 11,
    fontWeight: '700',
  },
  historyTime: {
    fontSize: 11,
  },
})
