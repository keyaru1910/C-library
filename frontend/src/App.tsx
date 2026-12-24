import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { AuthProvider, useAuth } from './context/AuthContext'
import { AuditLogsPage } from './pages/AuditLogsPage'
import { CatalogPage } from './pages/CatalogPage'
import { CirculationDeskPage } from './pages/CirculationDeskPage'
import { LoginPage } from './pages/LoginPage'
import { ReaderPortalPage } from './pages/ReaderPortalPage'
import { ReadersPage } from './pages/ReadersPage'
import { ReportsPage } from './pages/ReportsPage'
import { ReservationsAndFinesPage } from './pages/ReservationsAndFinesPage'
import { ScannerDeskPage } from './pages/ScannerDeskPage'

function AppRoutes() {
  const { user, isStaff, isAdminOrManagement } = useAuth()

  if (!user) {
    return <LoginPage />
  }

  const defaultRoute = isStaff
    ? '/circulation'
    : isAdminOrManagement
      ? '/readers'
      : '/catalog'

  return (
    <Routes>
      <Route element={<AppLayout />}>
        {isStaff && (
          <>
            <Route path="/circulation" element={<CirculationDeskPage />} />
            <Route path="/scanner" element={<ScannerDeskPage />} />
          </>
        )}
        <Route path="/catalog" element={<CatalogPage />} />
        {(isStaff || isAdminOrManagement) && (
          <>
            <Route path="/readers" element={<ReadersPage />} />
            <Route
              path="/reservations"
              element={<ReservationsAndFinesPage />}
            />
            <Route path="/reports" element={<ReportsPage />} />
          </>
        )}
        {!isStaff && <Route path="/portal" element={<ReaderPortalPage />} />}
        {isAdminOrManagement && (
          <Route path="/audit" element={<AuditLogsPage />} />
        )}
        <Route path="*" element={<Navigate to={defaultRoute} replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
