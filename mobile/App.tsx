import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { AuthProvider, useAuth } from './src/context/AuthContext'
import { LoginScreen } from './src/screens/LoginScreen'
import { MainTabNavigator } from './src/screens/MainTabNavigator'
import { ThemeProvider, useTheme } from './src/theme/ThemeContext'

function MobileAppContent() {
  const { user, initializing } = useAuth()
  const { theme, isDark } = useTheme()

  if (initializing) {
    return (
      <View
        style={[styles.loadingScreen, { backgroundColor: theme.background }]}
      >
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    )
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {user ? <MainTabNavigator /> : <LoginScreen />}
    </>
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <MobileAppContent />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  loadingScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
