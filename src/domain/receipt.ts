import { allDoctors, doctorCredentials, doctorIdOf, regNoLine, type Doctor, type MainDoctorFields } from './doctors'
import { due, formatPaise, MODE_LABEL, type Bill, type Payment } from './billing'

export const RECEIPT_TITLE: Record<Bill['kind'], string> = { op: 'Receipt', pharmacy: 'Pharmacy receipt', lab: 'Lab receipt' }

/** The doctor named on a receipt: the bill's doctor for OP and lab bills, nobody for pharmacy sales. */
export function receiptDoctor(
  clinic: MainDoctorFields & { doctors?: Doctor[] },
  bill: Pick<Bill, 'kind' | 'doctorId'>,
): Doctor | undefined {
  if (bill.kind === 'pharmacy') return undefined
  const id = doctorIdOf(bill)
  return allDoctors(clinic).find((d) => d.id === id)
}

/** "Dr. Priya Raman, MBBS · Reg. No. TNMC 1" (just the name when nothing else is filled in). */
export function doctorLine(d: Doctor): string {
  return [d.name, [doctorCredentials(d), regNoLine(d)].filter(Boolean).join(' · ')].filter(Boolean).join(', ')
}

/** Payments that count on a receipt: cancelled ones are left out. */
export const receiptPayments = (payments: Payment[]) => payments.filter((p) => p.status === 'active')

/** The receipt as a WhatsApp message. */
export function receiptText(
  clinic: MainDoctorFields & { name: string; phone?: string; address?: string; doctors?: Doctor[] },
  bill: Bill,
  payments: Payment[],
  shortDate: (date: string) => string,
): string {
  const doctor = receiptDoctor(clinic, bill)
  const lines = [`*${clinic.name}*`]
  if (doctor) lines.push(doctorLine(doctor))
  lines.push(
    '',
    `${RECEIPT_TITLE[bill.kind]} ${bill.billNo} · ${shortDate(bill.date)}`,
    `${bill.patientName}${bill.patientCode ? ` (${bill.patientCode})` : ''}`,
    '',
  )
  for (const i of bill.items) lines.push(`${i.name}${i.qty > 1 ? ` × ${i.qty}` : ''}: ${formatPaise(i.amount)}`)
  if (bill.discount > 0) lines.push(`Discount: − ${formatPaise(bill.discount)}`)
  lines.push(`*Total: ${formatPaise(bill.total)}*`)
  if (bill.status === 'cancelled') {
    lines.push('', 'This bill was cancelled.')
  } else {
    const paid = receiptPayments(payments)
    const modes = [...new Set(paid.map((p) => MODE_LABEL[p.mode]))].join(', ')
    lines.push(`Paid: ${formatPaise(bill.paid)}${modes ? ` (${modes})` : ''}`)
    const left = due(bill)
    if (left > 0) lines.push(`Due: ${formatPaise(left)}`)
  }
  if (clinic.phone) lines.push('', `Clinic: ${clinic.phone}`)
  lines.push('Thank you.')
  return lines.join('\n')
}
