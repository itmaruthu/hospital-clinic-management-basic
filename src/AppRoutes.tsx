import { Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { RequireOwner } from './features/auth/AuthGate'
import { ClinicSettingsPage } from './features/settings/ClinicSettingsPage'
import { ServicesPage } from './features/settings/ServicesPage'
import { StaffPage } from './features/settings/StaffPage'
import { MorePage } from './pages/MorePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PatientsPage } from './pages/PatientsPage'
import { PharmacyPage } from './pages/PharmacyPage'
import { ReportsPage } from './pages/ReportsPage'
import { TodayPage } from './pages/TodayPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<TodayPage />} />
        <Route path="patients" element={<PatientsPage />} />
        <Route path="pharmacy" element={<PharmacyPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="more" element={<MorePage />} />
        <Route path="settings/clinic" element={<RequireOwner><ClinicSettingsPage /></RequireOwner>} />
        <Route path="settings/services" element={<RequireOwner><ServicesPage /></RequireOwner>} />
        <Route path="settings/staff" element={<RequireOwner><StaffPage /></RequireOwner>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
