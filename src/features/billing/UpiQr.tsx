import { useEffect, useRef, useState } from 'react'
import { formatPaise, type Paise } from '../../domain/billing'
import { upiPayUri, type UpiPayee } from '../../domain/upi'
import { qrPath } from '../../lib/qr'
import { Button } from '../../ui/Button'

/** A scannable QR code, drawn as SVG so it stays sharp at any size and works offline. */
export function QrImage({ text, label, className = '' }: { text: string; label: string; className?: string }) {
  const { path, size } = qrPath(text)
  // A quiet zone of 3 modules on each side, which scanners need.
  return (
    <svg viewBox={`-3 -3 ${size + 6} ${size + 6}`} role="img" aria-label={label} className={`block bg-white ${className}`} shapeRendering="crispEdges">
      <path d={path} fill="#000" />
    </svg>
  )
}

interface PayProps {
  payee: UpiPayee
  amount: Paise
  /** Shown in the patient's UPI app, e.g. the bill number. */
  note: string
}

/**
 * "Show UPI QR" button and the full-screen QR the patient scans. The app can't see the payment,
 * so the screen reminds staff to check their own UPI app before saving.
 */
export function UpiPayButton({ payee, amount, note }: PayProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d || !open) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
  }, [open])

  function close() {
    ref.current?.close?.()
    setOpen(false)
  }

  return (
    <>
      <Button variant="secondary" full disabled={amount <= 0} onClick={() => setOpen(true)}>
        Show UPI QR · {formatPaise(amount)}
      </Button>
      {open && (
        <dialog
          ref={ref}
          aria-labelledby="upi-qr-title"
          onClose={() => setOpen(false)}
          onCancel={() => setOpen(false)}
          className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-lg border border-stone-200 bg-white p-5 text-stone-900 backdrop:bg-stone-900/60"
        >
          <h2 id="upi-qr-title" className="text-center text-sm font-medium text-stone-600">
            Scan with any UPI app to pay
          </h2>
          <p className="mt-1 text-center text-3xl font-semibold tabular-nums">{formatPaise(amount)}</p>
          <p className="mt-0.5 text-center text-sm text-stone-600">
            {payee.name} · {payee.upiId}
          </p>
          <QrImage text={upiPayUri(payee, amount, note)} label={`UPI QR code for ${formatPaise(amount)} to ${payee.upiId}`} className="mx-auto mt-4 w-full max-w-72" />
          <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
            Save the bill only after the payment shows in the clinic's UPI app.
          </p>
          <Button full className="mt-4" onClick={close}>
            Done
          </Button>
        </dialog>
      )}
    </>
  )
}
