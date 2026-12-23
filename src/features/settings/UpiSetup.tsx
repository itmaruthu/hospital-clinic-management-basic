import { useId, useState } from 'react'
import { clinicPayee, parseUpiUri, upiPayUri } from '../../domain/upi'
import { readQrFromImage } from '../../lib/qr'
import { QrImage } from '../billing/UpiQr'

interface Props {
  clinicName: string
  upiId: string
  upiUri: string
  /** A UPI ID (and the QR's link) read from a photo of the clinic's QR stand. */
  onRead: (upiId: string, upiUri: string) => void
}

/**
 * Under the UPI ID box: read the ID from a photo of the clinic's own QR stand (PhonePe,
 * GPay, Paytm…), and preview the QR patients will scan, with a ₹1 test.
 */
export function UpiSetup({ clinicName, upiId, upiUri, onRead }: Props) {
  const inputId = useId()
  const [status, setStatus] = useState<{ tone: 'ok' | 'error' | 'busy'; text: string } | null>(null)
  const payee = clinicPayee({ name: clinicName || 'Clinic', upiId, upiUri })

  async function read(file: File | undefined) {
    if (!file) return
    setStatus({ tone: 'busy', text: 'Reading the QR…' })
    try {
      const parsed = parseUpiUri((await readQrFromImage(file)) ?? '')
      if (!parsed) {
        setStatus({ tone: 'error', text: 'No UPI QR found in that photo. Take a close, clear photo of the QR, or type the UPI ID.' })
        return
      }
      onRead(parsed.upiId, parsed.uri)
      setStatus({ tone: 'ok', text: `Found ${parsed.upiId}${parsed.payeeName ? ` (${parsed.payeeName})` : ''}. Save to keep it.` })
    } catch {
      setStatus({ tone: 'error', text: "Couldn't open that photo. Try another, or type the UPI ID." })
    }
  }

  return (
    <div className="-mt-2 space-y-3">
      <div>
        <label
          htmlFor={inputId}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600"
        >
          Read UPI ID from a photo of your QR
        </label>
        <input id={inputId} type="file" accept="image/*" className="sr-only" onChange={(e) => void read(e.target.files?.[0]).then(() => (e.target.value = ''))} />
        <p className="mt-1 text-xs text-stone-600">Use the QR stand from PhonePe, Google Pay, Paytm or your bank.</p>
        {status && (
          <p role="status" className={`mt-1 text-sm ${status.tone === 'error' ? 'text-red-700' : status.tone === 'ok' ? 'text-emerald-800' : 'text-stone-600'}`}>
            {status.text}
          </p>
        )}
      </div>

      {payee && (
        <div className="flex gap-4 rounded-lg border border-stone-200 bg-stone-50 p-3">
          <QrImage text={upiPayUri(payee, 100, 'ClinicDesk test')} label={`Test QR for ₹1 to ${payee.upiId}`} className="w-28 shrink-0 rounded" />
          <div className="text-sm">
            <p className="font-medium">Patients will see a QR like this, with the bill amount.</p>
            <p className="mt-1 text-stone-600">Test it once: scan this with your own phone, pay ₹1, and check it reaches the clinic's account.</p>
          </div>
        </div>
      )}
    </div>
  )
}
