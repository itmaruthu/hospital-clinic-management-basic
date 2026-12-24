import { Route, Routes } from 'react-router-dom'
import { AppRoutes } from './AppRoutes'
import { AdminPage } from './features/admin/AdminPage'
import { AuthGate } from './features/auth/AuthGate'
import { AuthProvider } from './features/auth/AuthProvider'
import { PlanGate } from './features/plan/PlanGate'
import { SelfTokenPage } from './features/selftoken/SelfTokenPage'

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        {/* The platform admin may have no clinic of their own, so /admin skips the clinic gate. */}
        <Route path="/admin" element={<AdminPage />} />
        {/* Patients scanning the waiting-room QR: no login. */}
        <Route path="/t/:clinicId" element={<SelfTokenPage />} />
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
