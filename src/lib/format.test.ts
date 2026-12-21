import { formatINR, formatPhone, normalizeIndianPhone } from './format'

describe('formatINR', () => {
  it('uses Indian digit grouping', () => {
    expect(formatINR(125000)).toBe('₹1,25,000')
    expect(formatINR(150.5)).toBe('₹150.5')
  })
})

describe('normalizeIndianPhone', () => {
  it.each([
    ['98765 43210', '9876543210'],
    ['+91 98765-43210', '9876543210'],
    ['09876543210', '9876543210'],
  ])('normalises %s', (input, expected) => {
    expect(normalizeIndianPhone(input)).toBe(expected)
  })

  it.each(['12345', '5876543210', '98765432101'])('rejects %s', (input) => {
    expect(normalizeIndianPhone(input)).toBeNull()
  })
})

describe('formatPhone', () => {
  it('groups an Indian mobile for display', () => {
    expect(formatPhone('+919876543210')).toBe('+91 98765 43210')
  })
})
