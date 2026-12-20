import { Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { MorePage } from './pages/MorePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PatientsPage } from './pages/PatientsPage'
import { PharmacyPage } from './pages/PharmacyPage'
import { ReportsPage } from './pages/ReportsPage'
import { TodayPage } from './pages/TodayPage'

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<TodayPage />} />
        <Route path="patients" element={<PatientsPage />} />
        <Route path="pharmacy" element={<PharmacyPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="more" element={<MorePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
