import { parseUpiUri, upiPayUri } from './upi'

describe('UPI links', () => {
  it('builds a payment link with the amount, in rupees, and a note', () => {
    expect(upiPayUri({ upiId: 'srilakshmi@okaxis', name: 'Sri Lakshmi Clinic' }, 15050, 'B-0007 fee')).toBe(
      'upi://pay?pa=srilakshmi@okaxis&pn=Sri%20Lakshmi%20Clinic&am=150.50&cu=INR&tn=B-0007%20fee',
    )
  })

  it("reads the UPI ID and name from a clinic's QR stand, keeping merchant details", () => {
    const parsed = parseUpiUri('upi://pay?pa=Q123456@ybl&pn=SRI%20LAKSHMI%20CLINIC&mc=8011&mode=02&am=10.00&tn=old')
    expect(parsed).toEqual({ upiId: 'Q123456@ybl', payeeName: 'SRI LAKSHMI CLINIC', uri: 'upi://pay?pa=Q123456@ybl&pn=SRI%20LAKSHMI%20CLINIC&mc=8011&mode=02' })
    // The stored link is reused, with this payment's amount added.
    expect(upiPayUri({ upiId: 'Q123456@ybl', name: 'Ignored', uri: parsed!.uri }, 20000, '')).toBe(
      'upi://pay?pa=Q123456@ybl&pn=SRI%20LAKSHMI%20CLINIC&mc=8011&mode=02&am=200.00&cu=INR',
    )
  })

  it('ignores a stored QR link once the UPI ID has been changed by hand', () => {
    expect(upiPayUri({ upiId: 'new@okicici', name: 'Clinic', uri: 'upi://pay?pa=old@ybl&mc=8011' }, 100, '')).toBe('upi://pay?pa=new@okicici&pn=Clinic&am=1.00&cu=INR')
  })

  it('refuses text that is not a UPI payment QR', () => {
    expect(parseUpiUri('https://example.com')).toBeNull()
    expect(parseUpiUri('upi://pay?pn=NoId')).toBeNull()
    expect(parseUpiUri('upi://pay?pa=not-an-id')).toBeNull()
  })
})
