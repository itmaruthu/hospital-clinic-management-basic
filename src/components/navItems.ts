import type { ComponentType, SVGProps } from 'react'
import { DoctorIcon, LabIcon, MoreIcon, PatientsIcon, PharmacyIcon, QueueIcon, ReportsIcon } from './icons'

export interface NavItem {
  to: string
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
}

const TODAY: NavItem = { to: '/', label: 'Today', Icon: QueueIcon }
const DOCTOR: NavItem = { to: '/doctor', label: 'Doctor', Icon: DoctorIcon }
const PATIENTS: NavItem = { to: '/patients', label: 'Patients', Icon: PatientsIcon }
const PHARMACY: NavItem = { to: '/pharmacy', label: 'Pharmacy', Icon: PharmacyIcon }
const LAB: NavItem = { to: '/lab', label: 'Lab', Icon: LabIcon }
const REPORTS: NavItem = { to: '/reports', label: 'Reports', Icon: ReportsIcon }
const MORE: NavItem = { to: '/more', label: 'More', Icon: MoreIcon }

export const NAV_ITEMS: NavItem[] = [TODAY, DOCTOR, PATIENTS, PHARMACY, REPORTS, MORE]

/**
 * The menu. Phones have room for six tabs: with the lab on, Lab takes the
 * place of Reports, which moves into More. Computers show everything.
 */
export function navItems(labOn: boolean, wide: boolean): NavItem[] {
  if (!labOn) return NAV_ITEMS
  return wide ? [TODAY, DOCTOR, PATIENTS, PHARMACY, LAB, REPORTS, MORE] : [TODAY, DOCTOR, PATIENTS, PHARMACY, LAB, MORE]
}
