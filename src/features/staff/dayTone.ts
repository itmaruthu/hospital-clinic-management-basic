import type { DayCode } from '../../domain/staff'

export const DAY_TONE: Record<DayCode, string> = {
  P: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  A: 'bg-red-50 text-red-800 ring-red-200',
  H: 'bg-amber-50 text-amber-900 ring-amber-200',
  L: 'bg-sky-50 text-sky-900 ring-sky-200',
  O: 'bg-stone-100 text-stone-700 ring-stone-200',
  X: 'bg-violet-50 text-violet-800 ring-violet-200',
}

export function timeText(at: { toDate(): Date } | null | undefined): string {
  return at ? at.toDate().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : ''
}
