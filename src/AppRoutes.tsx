import { Navigate, Route, Routes } from 'react-router-dom'
import { ActivityPage } from './features/activity/ActivityPage'
import { HelpPage } from './features/help/HelpPage'
import { AppShell } from './components/AppShell'
import { RequireOwner } from './features/auth/AuthGate'
import { BillPage } from './features/billing/BillPage'
import { NewBillPage } from './features/billing/NewBillPage'
import { DuesPage } from './features/dues/DuesPage'
import { ExpensesPage } from './features/expenses/ExpensesPage'
import { NewExpensePage } from './features/expenses/NewExpensePage'
import { NewSalePage } from './features/pharmacy/NewSalePage'
import { PharmacyPage } from './features/pharmacy/PharmacyPage'
import { MedicinePage } from './features/stock/MedicinePage'
import { PlansPage } from './features/plan/PlansPage'
import { RxPage } from './features/rx/RxPage'
import { SelfTokenQrPage } from './features/selftoken/SelfTokenQrPage'
import { DoctorsPage } from './features/settings/DoctorsPage'
import { StockPage } from './features/stock/StockPage'
import { ReportsPage } from './features/reports/ReportsPage'
import { EditPatientPage } from './features/patients/EditPatientPage'
import { NewPatientPage } from './features/patients/NewPatientPage'
import { PatientPage } from './features/patients/PatientPage'
import { PatientsPage } from './features/patients/PatientsPage'
import { BackupPage } from './features/settings/BackupPage'
import { ClinicSettingsPage } from './features/settings/ClinicSettingsPage'
import { ServicesPage } from './features/settings/ServicesPage'
import { StaffPage } from './features/settings/StaffPage'
import { MorePage } from './pages/MorePage'
import { ContactPage } from './pages/ContactPage'
import { DoctorPage } from './features/doctor/DoctorPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { StaffPage as StaffRegisterPage } from './features/staff/StaffPage'
import { AttendanceDayPage } from './features/staff/AttendanceDayPage'
import { EmployeePage } from './features/staff/EmployeePage'
import { EmployeeFormPage } from './features/staff/EmployeeFormPage'
import { PayrollPage } from './features/staff/PayrollPage'
import { PayslipPage } from './features/staff/PayslipPage'
import { TodayPage } from './features/queue/TodayPage'
import { LabPage } from './features/lab/LabPage'
import { LabOrderPage } from './features/lab/LabOrderPage'
import { LabTestEditPage, LabTestsPage } from './features/lab/LabTestsPage'
import { NewLabOrderPage } from './features/lab/NewLabOrderPage'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<TodayPage />} />
        <Route path="patients" element={<PatientsPage />} />
        <Route path="patients/new" element={<NewPatientPage />} />
        <Route path="patients/:id" element={<PatientPage />} />
        <Route path="patients/:id/edit" element={<EditPatientPage />} />
        <Route path="bill/new" element={<NewBillPage />} />
        <Route path="bills/:id" element={<BillPage />} />
        <Route path="visits/:id/rx" element={<RxPage />} />
        <Route path="self-token" element={<SelfTokenQrPage />} />
        <Route path="contact" element={<ContactPage />} />
        <Route path="doctor" element={<DoctorPage />} />
        <Route path="pharmacy" element={<PharmacyPage />} />
        <Route path="pharmacy/new" element={<NewSalePage />} />
        <Route path="pharmacy/stock" element={<StockPage />} />
        <Route
          path="plans"
          element={
            <RequireOwner>
              <PlansPage />
            </RequireOwner>
          }
        />
        <Route path="pharmacy/stock/:id" element={<MedicinePage />} />
        <Route path="lab" element={<LabPage />} />
        <Route path="lab/new" element={<NewLabOrderPage />} />
        <Route
          path="lab/tests"
          element={
            <RequireOwner>
              <LabTestsPage />
            </RequireOwner>
          }
        />
        <Route
          path="lab/tests/:code"
          element={
            <RequireOwner>
              <LabTestEditPage />
            </RequireOwner>
          }
        />
        <Route path="lab/:id" element={<LabOrderPage />} />
        <Route path="staff" element={<StaffRegisterPage />} />
        <Route path="staff/attendance" element={<AttendanceDayPage />} />
        <Route
          path="staff/new"
          element={
            <RequireOwner>
              <EmployeeFormPage />
            </RequireOwner>
          }
        />
        <Route path="staff/:id" element={<EmployeePage />} />
        <Route
          path="staff/:id/edit"
          element={
            <RequireOwner>
              <EmployeeFormPage />
            </RequireOwner>
          }
        />
        <Route
          path="payroll"
          element={
            <RequireOwner>
              <PayrollPage />
            </RequireOwner>
          }
        />
        <Route path="payslips/:id" element={<PayslipPage />} />
        <Route path="dues" element={<DuesPage />} />
        <Route path="expenses" element={<ExpensesPage />} />
        <Route path="expenses/new" element={<NewExpensePage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route
          path="activity"
          element={
            <RequireOwner>
              <ActivityPage />
            </RequireOwner>
          }
        />
        <Route path="help" element={<HelpPage />} />
        <Route path="more" element={<MorePage />} />
        <Route
          path="settings/clinic"
          element={
            <RequireOwner>
              <ClinicSettingsPage />
            </RequireOwner>
          }
        />
        <Route
          path="settings/services"
          element={
            <RequireOwner>
              <ServicesPage />
            </RequireOwner>
          }
        />
        <Route
          path="settings/backup"
          element={
            <RequireOwner>
              <BackupPage />
            </RequireOwner>
          }
        />
        <Route
          path="settings/staff"
          element={
            <RequireOwner>
              <StaffPage />
            </RequireOwner>
          }
        />
        <Route
          path="settings/doctors"
          element={
            <RequireOwner>
              <DoctorsPage />
            </RequireOwner>
          }
        />
        {/* After signing in from the public page's "/signin" link. */}
        <Route path="signin" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
