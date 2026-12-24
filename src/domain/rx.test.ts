import { checkRx, courseQty, dosesPerDay, rxText, type RxDraftItem } from './rx'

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
      { patientName: 'Lakshmi', date: '2026-12-24', items: [{ name: 'Paracetamol 500', dose: '1-0-1', timing: 'after', days: 3, qty: 6 }], advice: 'Rest', followUp: '2026-12-29' },
    )
    expect(text).toContain('1. Paracetamol 500: 1-0-1 · After food · 3 days (6)')
    expect(text).toContain('Advice: Rest')
    expect(text).toContain('Review visit: 2026-12-29')
  })
})
