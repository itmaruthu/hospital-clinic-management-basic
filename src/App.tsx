import { Route, Routes } from 'react-router-dom'
import { AppRoutes } from './AppRoutes'
import { AdminPage } from './features/admin/AdminPage'
import { AuthGate } from './features/auth/AuthGate'
import { AuthProvider } from './features/auth/AuthProvider'
import { PlanGate } from './features/plan/PlanGate'

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* The platform admin may have no clinic of their own, so /admin skips the clinic gate. */}
        <Route path="/admin" element={<AdminPage />} />
        <Route
          path="*"
          element={
            <AuthGate>
              <PlanGate>
                <AppRoutes />
              </PlanGate>
            </AuthGate>
          }
        />
      </Routes>
    </AuthProvider>
  )
}
