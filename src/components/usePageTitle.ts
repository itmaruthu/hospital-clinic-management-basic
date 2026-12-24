import { useEffect } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { APP_NAME } from '../config/app'

// Generic names only: a patient's name in the tab title would end up in the
// browser history of a shared reception computer.
const TITLES: [pattern: string, title: string][] = [
  ['/', 'Today'],
  ['/patients', 'Patients'],
  ['/patients/new', 'New patient'],
  ['/patients/:id/edit', 'Edit patient'],
  ['/patients/:id', 'Patient'],
  ['/bill/new', 'New bill'],
  ['/bills/:id', 'Bill'],
  ['/pharmacy', 'Pharmacy'],
  ['/pharmacy/new', 'New sale'],
  ['/pharmacy/stock', 'Medicine stock'],
  ['/plans', 'Plans'],
  ['/visits/:id/rx', 'Prescription'],
  ['/self-token', 'Patient self-token'],
  ['/contact', 'Contact us'],
  ['/doctor', 'Doctor'],
  ['/pharmacy/stock/:id', 'Medicine'],
  ['/dues', 'Dues'],
  ['/expenses', 'Expenses'],
  ['/expenses/new', 'Add expense'],
  ['/reports', 'Reports'],
  ['/activity', 'Activity log'],
  ['/help', 'Help'],
  ['/more', 'More'],
  ['/settings/clinic', 'Clinic details'],
  ['/settings/services', 'Services & fees'],
  ['/settings/backup', 'Backup'],
  ['/settings/staff', 'App logins'],
  ['/lab', 'Lab'],
  ['/lab/new', 'New lab order'],
  ['/lab/tests', 'Tests and prices'],
  ['/lab/tests/new', 'Add own test'],
  ['/lab/tests/:code', 'Lab test'],
  ['/lab/:id', 'Lab order'],
  ['/staff', 'Staff & attendance'],
  ['/staff/attendance', 'Mark attendance'],
  ['/staff/new', 'Add staff'],
  ['/staff/:id/edit', 'Change staff details'],
  ['/staff/:id', 'Staff member'],
  ['/payroll', 'Payroll'],
  ['/payslips/:id', 'Payslip'],
  ['/settings/doctors', 'Doctors'],
]

export function pageTitle(pathname: string): string {
  const hit = TITLES.find(([pattern]) => matchPath(pattern, pathname))
  return hit ? `${hit[1]} · ${APP_NAME}` : APP_NAME
}

/** Keeps the browser tab title in step with the screen (WCAG 2.4.2 Page Titled). */
export function usePageTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    document.title = pageTitle(pathname)
  }, [pathname])
}
