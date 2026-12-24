import {
  checkRx,
  courseQty,
  daysBetween,
  dosesPerDay,
  dueFollowUps,
  reminderText,
  rxText,
  waitingForPharmacy,
  type Prescription,
  type RxDraftItem,
} from './rx'

const row = (o: Partial<RxDraftItem>): RxDraftItem => ({ key: 'a', name: '', dose: '', timing: 'after', days: '', qty: '', ...o })

describe('prescriptions', () => {
  it('works out the course quantity from a 1-0-1 dose', () => {
    expect(dosesPerDay('1-0-1')).toBe(2)
    expect(dosesPerDay('½-0-½')).toBe(1)
    expect(dosesPerDay('SOS')).toBeNull()
    expect(courseQty('1-1-1', 5)).toBe(15)
    expect(courseQty('½-0-0', 5)).toBe(3)
    expect(courseQty('SOS', 5)).toBe(0)
  })

  it('checks rows, skips blank ones, and fills the quantity', () => {
    const ok = checkRx([row({ name: ' Paracetamol  500 ', dose: '1-0-1', days: '3' }), row({ key: 'b' })], '')
    expect(ok.items).toEqual([{ name: 'Paracetamol 500', dose: '1-0-1', timing: 'after', days: 3, qty: 6 }])
    expect(checkRx([row({ key: 'b' })], '').errors.items).toBe('Add at least one medicine')
    expect(checkRx([row({ name: 'Cetirizine', days: '5' })], '').errors.lines.a).toBe('Choose how to take it, e.g. 1-0-1')
  })

  it('writes the WhatsApp text', () => {
    const text = rxText(
      { name: 'Sri Clinic', doctorName: 'Dr. Priya', phone: '9876543210' },
      {
        patientName: 'Lakshmi',
        date: '2026-12-24',
        items: [{ name: 'Paracetamol 500', dose: '1-0-1', timing: 'after', days: 3, qty: 6 }],
        advice: 'Rest',
        followUp: '2026-12-29',
      },
      'MBBS · Reg. No. TNMC 1',
    )
    expect(text).toContain('Dr. Priya, MBBS · Reg. No. TNMC 1')
    expect(text).toContain('1. Paracetamol 500: 1-0-1 · After food · 3 days (6)')
    expect(text).toContain('Advice: Rest')
    expect(text).toContain('Review visit: 2026-12-29')
  })
})

describe('review visits', () => {
  const rx = (patientId: string, date: string, followUp?: string) =>
    ({ id: `${patientId}-${date}`, patientId, patientName: patientId, date, followUp, items: [], advice: '' }) as unknown as Prescription

  it('lists overdue (up to a week), today and tomorrow, latest prescription per patient', () => {
    const due = dueFollowUps(
      [
        rx('asha', '2026-12-19', '2026-12-24'),
        rx('bala', '2026-12-10', '2026-12-15'), // 9 days late: dropped
        rx('chitra', '2026-12-20', '2026-12-25'),
        rx('devi', '2026-12-14', '2026-12-21'),
        rx('devi', '2026-12-21', '2026-12-31'), // newer Rx moves the review: dropped
        rx('esha', '2026-12-20', '2026-12-24'), // already has a token today
        rx('farid', '2026-12-20', '2026-12-26'), // two days away
      ],
      '2026-12-24',
      new Set(['esha']),
    )
    expect(due.map((f) => [f.rx.patientId, f.inDays])).toEqual([
      ['asha', 0],
      ['chitra', 1],
    ])
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
  })

  it('writes the reminder', () => {
    const text = reminderText(
      { name: 'Sri Clinic', doctorName: 'Dr. Priya', phone: '9876543210' },
      { rx: rx('Asha', '2026-12-19', '2026-12-24'), inDays: 0 },
      '24 Dec',
    )
    expect(text).toBe(
      'Hello Asha,\nThis is a reminder from Sri Clinic. Dr. Priya asked you to come back for a review visit today.\nFor any questions, call 9876543210.',
    )
  })
})

describe('pharmacy waiting list', () => {
  it('keeps a prescription until a pharmacy sale is made from it', () => {
    const rx = (visitId: string) => ({ id: visitId, visitId, items: [] }) as unknown as Prescription
    const bill = (visitId: string | null, kind = 'pharmacy', status = 'active') => ({ kind, status, visitId })
    expect(
      waitingForPharmacy(
        [rx('v1'), rx('v2'), rx('v3')],
        [bill('v1'), bill('v2', 'op'), bill('v3', 'pharmacy', 'cancelled'), bill(null)],
      ).map((r) => r.id),
    ).toEqual(['v2', 'v3'])
  })
})
