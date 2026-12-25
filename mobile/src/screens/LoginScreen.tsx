import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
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
import {
  detectDefaultServerUrl,
  testServerConnection,
} from '../services/apiClient'

function formatNetworkError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  if (
    raw.includes('NoRouteToHostException') ||
    raw.includes('Network request failed') ||
    raw.includes('Failed to fetch') ||
    raw.includes('Aborted')
  ) {
    return (
      'Không kết nối được tới máy chủ Backend. Hãy kiểm tra:\n' +
      '1. Backend (Spring Boot / Docker) đang chạy trên máy tính.\n' +
      '2. Điện thoại và máy tính dùng chung mạng Wi-Fi (tắt 4G/VPN nếu cần).\n' +
      '3. Địa chỉ IP đúng (máy tính hiện tại: ' +
      detectDefaultServerUrl() +
      ') và Firewall Windows cho phép cổng 8080.'
    )
  }
  return raw
}

/**
 * Màn hình đăng nhập cho app điện thoại C library, có phần cấu hình địa chỉ Server Backend (LAN / Domain).
 */
export function LoginScreen() {
  const { serverUrl, updateServerUrl, login } = useAuth()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [serverInput, setServerInput] = useState(serverUrl)
  const [showServerConfig, setShowServerConfig] = useState(false)

  const [loading, setLoading] = useState(false)
  const [testingConn, setTestingConn] = useState(false)
  const [connStatus, setConnStatus] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    setServerInput(serverUrl)
  }, [serverUrl])

  const handleTestConnection = async () => {
    setTestingConn(true)
    setErrorMessage(null)
    setConnStatus(null)
    try {
      const okUrl = await testServerConnection(serverInput)
      await updateServerUrl(okUrl)
      setServerInput(okUrl)
      setConnStatus(`Kết nối thành công tới ${okUrl}`)
    } catch (err) {
      setErrorMessage(formatNetworkError(err))
    } finally {
      setTestingConn(false)
    }
  }

  const handleSubmitLogin = async () => {
    if (!username.trim() || !password) {
      setErrorMessage('Vui lòng nhập tên đăng nhập và mật khẩu.')
      return
    }

    setLoading(true)
    setErrorMessage(null)
    setConnStatus(null)

    try {
      await updateServerUrl(serverInput)
      await login(username, password)
    } catch (err) {
      setErrorMessage(formatNetworkError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.flexOne}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandHeader}>
            <View style={styles.logoBadge}>
              <Ionicons name="book" size={32} color="#007A55" />
            </View>
            <Text style={styles.brandTitle}>C library Mobile</Text>
            <Text style={styles.brandSubtitle}>
              Chụp ảnh bìa sách nhanh bằng AI · Đồng bộ trực tiếp với Web
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Đăng nhập tài khoản</Text>

            {errorMessage && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color="#DC2626" />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Tên đăng nhập</Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="VD: librarian hoặc admin"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Mật khẩu</Text>
              <View style={styles.passwordWrapper}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Nhập mật khẩu"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  style={styles.passwordInput}
                  placeholderTextColor="#9CA3AF"
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeButton}
                  accessibilityLabel="Ẩn hiện mật khẩu"
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color="#5B6472"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Cấu hình địa chỉ Server Backend (dành cho mạng LAN / máy tính chạy backend) */}
            <TouchableOpacity
              onPress={() => setShowServerConfig((prev) => !prev)}
              style={styles.serverToggle}
            >
              <Ionicons name="server-outline" size={16} color="#007A55" />
              <Text style={styles.serverToggleText}>
                {showServerConfig
                  ? 'Ẩn cấu hình địa chỉ Server'
                  : `Server: ${serverInput}`}
              </Text>
            </TouchableOpacity>

            {connStatus && (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle" size={18} color="#007A55" />
                <Text style={styles.successText}>{connStatus}</Text>
              </View>
            )}

            {showServerConfig && (
              <View style={styles.serverConfigBox}>
                <Text style={styles.label}>Địa chỉ Backend API</Text>
                <TextInput
                  value={serverInput}
                  onChangeText={setServerInput}
                  placeholder={detectDefaultServerUrl()}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={styles.input}
                  placeholderTextColor="#9CA3AF"
                />
                <View style={styles.serverActionRow}>
                  <TouchableOpacity
                    onPress={() => setServerInput(detectDefaultServerUrl())}
                    style={styles.detectBtn}
                  >
                    <Text style={styles.detectBtnText}>Lấy IP tự động</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => void handleTestConnection()}
                    disabled={testingConn}
                    style={styles.testConnBtn}
                  >
                    {testingConn ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.testConnBtnText}>
                        Kiểm tra kết nối
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
                <Text style={styles.helperText}>
                  Nhập IP máy tính đang chạy Spring Boot cùng mạng Wi-Fi (VD:
                  http://192.168.2.11:8080/api/v1).
                </Text>
              </View>
            )}

            <TouchableOpacity
              onPress={() => void handleSubmitLogin()}
              disabled={loading}
              style={[styles.loginButton, loading && styles.loginButtonDisabled]}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.loginButtonText}>Đăng nhập</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: '#EBF5F1',
    borderWidth: 1,
    borderColor: '#BFE3D5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  brandTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111827',
  },
  brandSubtitle: {
    fontSize: 13,
    color: '#5B6472',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    padding: 20,
    gap: 14,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#DC2626',
    fontWeight: '500',
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EBF5F1',
    borderWidth: 1,
    borderColor: '#BFE3D5',
    borderRadius: 10,
    padding: 10,
  },
  successText: {
    flex: 1,
    fontSize: 13,
    color: '#007A55',
    fontWeight: '600',
  },
  serverActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  detectBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detectBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111827',
  },
  testConnBtn: {
    flex: 1.2,
    height: 38,
    borderRadius: 8,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  testConnBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  input: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#111827',
  },
  passwordWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D9DDE3',
    backgroundColor: '#FFFFFF',
  },
  passwordInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#111827',
  },
  eyeButton: {
    paddingHorizontal: 12,
    height: '100%',
    justifyContent: 'center',
  },
  serverToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  serverToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#007A55',
    flex: 1,
  },
  serverConfigBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
    gap: 6,
  },
  helperText: {
    fontSize: 11,
    color: '#5B6472',
    lineHeight: 16,
  },
  loginButton: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#007A55',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
})
