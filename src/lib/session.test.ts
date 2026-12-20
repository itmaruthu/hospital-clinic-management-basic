import { localDateKey, sessionFor } from './session'

describe('sessionFor', () => {
  it('splits morning and evening at 2 PM by default', () => {
    expect(sessionFor(new Date(2026, 0, 5, 9, 30))).toBe('morning')
    expect(sessionFor(new Date(2026, 0, 5, 13, 59))).toBe('morning')
    expect(sessionFor(new Date(2026, 0, 5, 14, 0))).toBe('evening')
    expect(sessionFor(new Date(2026, 0, 5, 21, 0))).toBe('evening')
  })

  it('respects a custom split hour', () => {
    expect(sessionFor(new Date(2026, 0, 5, 15, 0), 16)).toBe('morning')
  })
})

describe('localDateKey', () => {
  it('formats local date as YYYY-MM-DD', () => {
    expect(localDateKey(new Date(2026, 2, 7, 23, 45))).toBe('2026-03-07')
  })
})
