import { DAY_LABEL, type DayStatus } from '../../domain/staff'
import { DAY_TONE } from './dayTone'

/** "Present", or "Not marked" (with what it counts as) for a day nobody marked. */
export function DayChip({ status }: { status: DayStatus }) {
  if (!status.marked && status.code === 'P' && !status.checkedIn) {
    return <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-stone-600 ring-1 ring-stone-300">Not marked</span>
  }
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${DAY_TONE[status.code]}`}>{DAY_LABEL[status.code]}</span>
}
