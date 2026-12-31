import { useState } from 'react'
import {
  ActivityIndicator,
  Image,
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
import { detectDefaultServerUrl } from '../services/apiClient'

function formatNetworkError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  if (
    raw.includes('NoRouteToHostException') ||
    raw.includes('Network request failed') ||
    raw.includes('Failed to fetch') ||
    raw.includes('Aborted')
  ) {
    const defaultUrl = detectDefaultServerUrl()
    if (defaultUrl.startsWith('https://')) {
      return (
        'Không kết nối được tới máy chủ (' +
        defaultUrl +
        ').\nHãy kiểm tra kết nối Internet (Wi-Fi/4G) trên điện thoại hoặc trạng thái VPS.'
      )
    }
    return (
      'Không kết nối được tới máy chủ Backend. Hãy kiểm tra:\n' +
      '1. Backend (Spring Boot / Docker) đang chạy trên máy tính.\n' +
      '2. Điện thoại và máy tính dùng chung mạng Wi-Fi (tắt 4G/VPN nếu cần).\n' +
      '3. Địa chỉ IP đúng (máy tính hiện tại: ' +
      defaultUrl +
      ') và Firewall Windows cho phép cổng 8080.'
    )
  }
  return raw
}

/**
 * Màn hình đăng nhập và đăng ký tài khoản cho app điện thoại C library.
 */
export function LoginScreen() {
  const { login, register } = useAuth()

  const [isRegisterMode, setIsRegisterMode] = useState(false)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const toggleMode = () => {
    setIsRegisterMode((prev) => !prev)
    setErrorMessage(null)
    setPassword('')
    setConfirmPassword('')
  }

  const handleSubmit = async () => {
    const trimmedUsername = username.trim()
    if (!trimmedUsername || !password) {
      setErrorMessage('Vui lòng nhập tên đăng nhập và mật khẩu.')
      return
    }

    if (isRegisterMode) {
      if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
        setErrorMessage('Tên đăng nhập phải từ 3 đến 50 ký tự.')
        return
      }
      if (!/^[A-Za-z0-9._-]+$/.test(trimmedUsername)) {
        setErrorMessage(
          'Tên đăng nhập chỉ được gồm chữ cái, số, dấu chấm, gạch dưới hoặc gạch ngang.'
        )
        return
      }
      if (password.length < 8) {
        setErrorMessage('Mật khẩu phải có tối thiểu 8 ký tự.')
        return
      }
      if (password !== confirmPassword) {
        setErrorMessage('Mật khẩu xác nhận không khớp.')
        return
      }
    }

    setLoading(true)
    setErrorMessage(null)

    try {
      if (isRegisterMode) {
        await register(trimmedUsername, password)
      } else {
        await login(trimmedUsername, password)
      }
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
              <Image
                source={require('../../assets/logo.png')}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.brandTitle}>C library Mobile</Text>
            <Text style={styles.brandSubtitle}>
              Chụp ảnh bìa sách nhanh bằng AI · Đồng bộ trực tiếp với Web
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {isRegisterMode ? 'Đăng ký tài khoản mới' : 'Đăng nhập tài khoản'}
            </Text>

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
                placeholder={
                  isRegisterMode
                    ? 'Từ 3-50 ký tự (chữ, số, . _ -)'
                    : 'VD: librarian hoặc admin'
                }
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
                  placeholder={
                    isRegisterMode ? 'Tối thiểu 8 ký tự' : 'Nhập mật khẩu'
                  }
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

            {isRegisterMode && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Xác nhận mật khẩu</Text>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Nhập lại mật khẩu"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  style={styles.input}
                  placeholderTextColor="#9CA3AF"
                />
              </View>
            )}

            <TouchableOpacity
              onPress={() => void handleSubmit()}
              disabled={loading}
              style={[styles.loginButton, loading && styles.loginButtonDisabled]}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.loginButtonText}>
                  {isRegisterMode ? 'Đăng ký tài khoản' : 'Đăng nhập'}
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.switchModeRow}>
              <Text style={styles.switchModeText}>
                {isRegisterMode ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}{' '}
              </Text>
              <TouchableOpacity onPress={toggleMode} activeOpacity={0.7}>
                <Text style={styles.switchModeLink}>
                  {isRegisterMode ? 'Đăng nhập' : 'Đăng ký tài khoản'}
                </Text>
              </TouchableOpacity>
            </View>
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
    width: 68,
    height: 68,
    borderRadius: 18,
    backgroundColor: '#EBF5F1',
    borderWidth: 1,
    borderColor: '#BFE3D5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoImage: {
    width: 48,
    height: 48,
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
  switchModeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: '#D9DDE3',
    paddingTop: 14,
    marginTop: 4,
  },
  switchModeText: {
    fontSize: 13,
    color: '#5B6472',
  },
  switchModeLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#007A55',
  },
})
