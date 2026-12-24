import type { ComponentType, SVGProps } from 'react'
import { DoctorIcon, MoreIcon, PatientsIcon, PharmacyIcon, QueueIcon, ReportsIcon } from './icons'

export interface NavItem {
  to: string
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Today', Icon: QueueIcon },
  { to: '/doctor', label: 'Doctor', Icon: DoctorIcon },
  { to: '/patients', label: 'Patients', Icon: PatientsIcon },
  { to: '/pharmacy', label: 'Pharmacy', Icon: PharmacyIcon },
  { to: '/reports', label: 'Reports', Icon: ReportsIcon },
  { to: '/more', label: 'More', Icon: MoreIcon },
]
