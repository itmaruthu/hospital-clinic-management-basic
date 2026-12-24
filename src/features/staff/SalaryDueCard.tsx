import { Link } from 'react-router-dom'
import { shortDate } from '../../domain/audit'
import { addMonths, dateIn, daysInMonth, employedOn, monthLabel, monthOf, salaryDueDate } from '../../domain/staff'
import { addDays } from '../../domain/stock'
import { useEmployees, usePayslips, usePayTerms } from './useStaff'

/**
 * Owner's reminder on Today: last month's salaries are due by the 7th, and
 * someone who left must get their final pay within 2 working days.
 */
export function SalaryDueCard({ today }: { today: string }) {
  const employees = useEmployees()
  const terms = usePayTerms()
  const payslips = usePayslips()
  if (!employees || !terms || !payslips) return null

  const paid = (id: string, month: string) => payslips.some((p) => p.employeeId === id && p.month === month && p.status === 'paid')
  const last = addMonths(monthOf(today), -1)
  const lastUnpaid = employees.filter(
    (e) => terms[e.id] && (employedOn(e, dateIn(last, daysInMonth(last))) || employedOn(e, dateIn(last, 1))) && !paid(e.id, last),
  )
  // Left in the last 10 days and their last month not paid yet.
  const leavers = employees.filter((e) => !e.active && e.leftOn && e.leftOn >= addDays(today, -10) && terms[e.id] && !paid(e.id, monthOf(e.leftOn)))
  if (lastUnpaid.length === 0 && leavers.length === 0) return null
  const due = salaryDueDate(last)
  const late = today > due

  return (
    <div className={`mb-4 rounded-lg px-4 py-3 text-sm ring-1 ${late ? 'bg-red-50 text-red-900 ring-red-200' : 'bg-amber-50 text-amber-900 ring-amber-200'}`} role="status">
      {lastUnpaid.length > 0 && (
        <p>
          <span className="font-semibold">
            Salaries for {monthLabel(last)}: {lastUnpaid.length} not paid
          </span>{' '}
          · {late ? 'were due' : 'due'} by {shortDate(due)}.{' '}
          <Link to={`/payroll?month=${last}`} className="font-semibold underline">
            Open payroll
          </Link>
        </p>
      )}
      {leavers.map((e) => (
        <p key={e.id} className={lastUnpaid.length ? 'mt-1' : ''}>
          {e.name} left on {shortDate(e.leftOn)}: final pay is due within 2 working days.{' '}
          <Link to={`/payroll?month=${monthOf(e.leftOn)}`} className="font-semibold underline">
            Pay now
          </Link>
        </p>
      ))}
    </div>
  )
}
