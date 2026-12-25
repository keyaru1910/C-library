import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../context/AuthContext'
import {
  detectDefaultServerUrl,
  testServerConnection,
} from '../services/apiClient'
import { getRoleLabel, useTheme } from '../theme/ThemeContext'

/**
 * Màn hình Tài khoản & Cài đặt (Tab 4): thông tin tài khoản, đổi chế độ sáng/tối, cấu hình Server Backend và đăng xuất.
 */
export function SettingsScreen() {
  const { user, serverUrl, updateServerUrl, logout } = useAuth()
  const { theme, isDark, toggleTheme } = useTheme()

  const [serverInput, setServerInput] = useState(serverUrl)
  const [testing, setTesting] = useState(false)
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)

  useEffect(() => {
    setServerInput(serverUrl)
  }, [serverUrl])

  const handleTestAndSaveServer = async () => {
    setTesting(true)
    setStatusMessage(null)
    try {
      const okUrl = await testServerConnection(serverInput)
      await updateServerUrl(okUrl)
      setServerInput(okUrl)
      setStatusMessage({
        type: 'ok',
        text: `Kết nối thành công và đã lưu: ${okUrl}`,
      })
    } catch (err) {
      setStatusMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Không kết nối được tới máy chủ Backend.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleResetDefaultServer = () => {
    const detected = detectDefaultServerUrl()
    setServerInput(detected)
    setStatusMessage(null)
  }

  const handleConfirmLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn có chắc chắn muốn đăng xuất khỏi ứng dụng?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Đăng xuất',
        style: 'destructive',
        onPress: () => {
          void logout()
        },
      },
    ])
  }

  const avatarInitial = user?.username ? user.username[0].toUpperCase() : 'U'

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      contentContainerStyle={styles.content}
    >
      {/* Thẻ thông tin tài khoản */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.profileRow}>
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
          <View style={styles.profileInfo}>
            <Text style={[styles.usernameText, { color: theme.text }]}>
              {user?.username ?? 'Người dùng'}
            </Text>
            <Text style={[styles.roleText, { color: theme.textSecondary }]}>
              Vai trò: {getRoleLabel(user?.role)}
            </Text>
          </View>
        </View>
      </View>

      {/* Cài đặt giao diện */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Giao diện hiển thị
        </Text>
        <View style={styles.settingRow}>
          <View style={styles.settingLabelGroup}>
            <Ionicons
              name={isDark ? 'moon' : 'sunny-outline'}
              size={20}
              color={theme.primary}
            />
            <View>
              <Text style={[styles.settingTitle, { color: theme.text }]}>
                Chế độ tối (Dark Mode)
              </Text>
              <Text
                style={[styles.settingSub, { color: theme.textSecondary }]}
              >
                Đồng bộ phong cách với phiên bản Web
              </Text>
            </View>
          </View>
          <Switch
            value={isDark}
            onValueChange={toggleTheme}
            trackColor={{ false: '#D1D5DB', true: theme.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* Cấu hình máy chủ Backend */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Kết nối máy chủ Backend
        </Text>
        <Text style={[styles.settingSub, { color: theme.textSecondary }]}>
          Dùng địa chỉ IP LAN của máy tính chạy Spring Boot (cổng 8080) hoặc
          tên miền HTTPS.
        </Text>

        <TextInput
          value={serverInput}
          onChangeText={setServerInput}
          placeholder={detectDefaultServerUrl()}
          placeholderTextColor={theme.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={[
            styles.input,
            {
              color: theme.text,
              backgroundColor: theme.surfaceAlt,
              borderColor: theme.border,
            },
          ]}
        />

        {statusMessage && (
          <View
            style={[
              styles.feedbackBox,
              {
                backgroundColor:
                  statusMessage.type === 'ok'
                    ? theme.primarySoft
                    : theme.dangerSoft,
                borderColor:
                  statusMessage.type === 'ok'
                    ? theme.primaryBorder
                    : theme.dangerBorder,
              },
            ]}
          >
            <Text
              style={[
                styles.feedbackText,
                {
                  color:
                    statusMessage.type === 'ok' ? theme.primary : theme.danger,
                },
              ]}
            >
              {statusMessage.text}
            </Text>
          </View>
        )}

        <View style={styles.btnRow}>
          <TouchableOpacity
            onPress={() => void handleTestAndSaveServer()}
            disabled={testing}
            style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
          >
            {testing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
            )}
            <Text style={styles.primaryBtnText}>
              {testing ? 'Đang kiểm tra...' : 'Kiểm tra & Lưu'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleResetDefaultServer}
            style={[
              styles.secondaryBtn,
              {
                backgroundColor: theme.surfaceAlt,
                borderColor: theme.border,
              },
            ]}
          >
            <Text style={[styles.secondaryBtnText, { color: theme.text }]}>
              Mặc định
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Thông tin phiên bản */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          Thông tin ứng dụng
        </Text>
        <Text style={[styles.infoLine, { color: theme.textSecondary }]}>
          C library Mobile · Phiên bản 1.0.0
        </Text>
        <Text style={[styles.infoLine, { color: theme.textSecondary }]}>
          Hỗ trợ chụp bìa sách 1 mặt (Tìm kiếm), 2 mặt (Nhập kho AI) và tra cứu
          trực tiếp kho sách.
        </Text>
      </View>

      {/* Nút đăng xuất */}
      <TouchableOpacity
        onPress={handleConfirmLogout}
        style={[
          styles.logoutBtn,
          {
            backgroundColor: theme.dangerSoft,
            borderColor: theme.dangerBorder,
          },
        ]}
      >
        <Ionicons name="log-out-outline" size={20} color={theme.danger} />
        <Text style={[styles.logoutBtnText, { color: theme.danger }]}>
          Đăng xuất tài khoản
        </Text>
      </TouchableOpacity>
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
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarBox: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 22,
    fontWeight: '700',
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  usernameText: {
    fontSize: 18,
    fontWeight: '700',
  },
  roleText: {
    fontSize: 13,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  settingLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  settingSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 14,
  },
  feedbackBox: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: '600',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    height: 42,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  infoLine: {
    fontSize: 13,
    lineHeight: 19,
  },
  logoutBtn: {
    borderWidth: 1,
    borderRadius: 12,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  logoutBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
})
