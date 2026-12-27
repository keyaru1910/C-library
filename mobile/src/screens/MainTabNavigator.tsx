import { useState } from 'react'
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useTheme } from '../theme/ThemeContext'
import {
  BookCaptureHomeScreen,
  type CaptureMode,
} from './BookCaptureHomeScreen'
import { CatalogScreen } from './CatalogScreen'
import {
  HomeDashboardScreen,
  type CaptureStartMode,
  type MobileTabKey,
} from './HomeDashboardScreen'
import { SettingsScreen } from './SettingsScreen'
import { LoansScreen } from './LoansScreen'

interface TabItemConfig {
  key: MobileTabKey
  label: string
  title: string
  icon: keyof typeof Ionicons.glyphMap
  activeIcon: keyof typeof Ionicons.glyphMap
}

const TABS: TabItemConfig[] = [
  {
    key: 'home',
    label: 'Trang chủ',
    title: 'C library Mobile',
    icon: 'home-outline',
    activeIcon: 'home',
  },
  {
    key: 'capture',
    label: 'Chụp & AI',
    title: 'Chụp & Nhận diện AI',
    icon: 'camera-outline',
    activeIcon: 'camera',
  },
  {
    key: 'catalog',
    label: 'Kho sách',
    title: 'Danh mục & Kho sách',
    icon: 'library-outline',
    activeIcon: 'library',
  },
  {
    key: 'loans',
    label: 'Mượn/Trả',
    title: 'Quản lý Mượn & Trả',
    icon: 'swap-horizontal-outline',
    activeIcon: 'swap-horizontal',
  },
  {
    key: 'settings',
    label: 'Tài khoản',
    title: 'Tài khoản & Cài đặt',
    icon: 'person-outline',
    activeIcon: 'person',
  },
]

/**
 * Khung điều hướng chính gồm 4 tab dưới đáy màn hình cho app điện thoại C library.
 */
export function MainTabNavigator() {
  const { theme } = useTheme()

  const [activeTab, setActiveTab] = useState<MobileTabKey>('home')
  const [captureMode, setCaptureMode] = useState<CaptureMode>('search')
  const [modeTrigger, setModeTrigger] = useState(0)
  const [activityRefreshSignal, setActivityRefreshSignal] = useState(0)

  const handleNavigateTab = (
    tab: MobileTabKey,
    nextCaptureMode?: CaptureStartMode
  ) => {
    if (nextCaptureMode) {
      setCaptureMode(nextCaptureMode)
      setModeTrigger((prev) => prev + 1)
    }
    setActiveTab(tab)
  }

  const currentTabConfig = TABS.find((t) => t.key === activeTab) ?? TABS[0]

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.surface }]}
      edges={['top', 'bottom']}
    >
      {/* Thanh tiêu đề trên cùng */}
      <View
        style={[
          styles.topHeader,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={styles.brandRow}>
          <View
            style={[
              styles.logoBadge,
              {
                backgroundColor: theme.primarySoft,
                borderColor: theme.primaryBorder,
              },
            ]}
          >
            <Image
              source={require('../../assets/logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
          </View>
          <Text style={[styles.headerTitle, { color: theme.text }]}>
            {currentTabConfig.title}
          </Text>
        </View>
      </View>

      {/* Nội dung từng tab */}
      <View style={[styles.contentArea, { backgroundColor: theme.background }]}>
        {activeTab === 'home' && (
          <HomeDashboardScreen
            onNavigateTab={handleNavigateTab}
            refreshSignal={activityRefreshSignal}
          />
        )}
        {activeTab === 'capture' && (
          <BookCaptureHomeScreen
            initialMode={captureMode}
            modeTrigger={modeTrigger}
            onActivityRecorded={() =>
              setActivityRefreshSignal((prev) => prev + 1)
            }
          />
        )}
        {activeTab === 'catalog' && <CatalogScreen />}
        {activeTab === 'loans' && <LoansScreen />}
        {activeTab === 'settings' && <SettingsScreen />}
      </View>

      {/* Thanh điều hướng 4 tab dưới đáy */}
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: theme.surface, borderTopColor: theme.border },
        ]}
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key
          return (
            <TouchableOpacity
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={styles.tabButton}
              activeOpacity={0.75}
            >
              <View
                style={[
                  styles.tabIconWrap,
                  isActive && { backgroundColor: theme.primarySoft },
                ]}
              >
                <Ionicons
                  name={isActive ? tab.activeIcon : tab.icon}
                  size={20}
                  color={isActive ? theme.primary : theme.textSecondary}
                />
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: isActive ? theme.primary : theme.textSecondary,
                    fontWeight: isActive ? '700' : '500',
                  },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          )
        })}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  topHeader: {
    height: 52,
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoBadge: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 24,
    height: 24,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  contentArea: {
    flex: 1,
  },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingBottom: 6,
    paddingHorizontal: 6,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabIconWrap: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tabLabel: {
    fontSize: 11,
  },
})
