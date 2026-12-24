import { Copyright } from '../../components/CompanyInfo'
import { RecaptchaVerifier, signInWithPhoneNumber, type ConfirmationResult } from 'firebase/auth'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toE164India } from '../../domain/validation'
import { APP_NAME } from '../../config/app'
import { auth } from '../../lib/firebase'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { FullScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'

const RESEND_SECONDS = 30

export function LoginPage() {
  useEffect(() => {
    document.title = `Sign in · ${APP_NAME}`
  }, [])
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const recaptchaBox = useRef<HTMLDivElement>(null)
  const verifier = useRef<RecaptchaVerifier | null>(null)

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  useEffect(() => () => verifier.current?.clear(), [])

  async function sendOtp() {
    const e164 = toE164India(phone)
    if (!e164) {
      setError('Enter a valid 10-digit mobile number.')
      return
    }
    if (!auth || !recaptchaBox.current) return
    setError('')
    setBusy(true)
    try {
      verifier.current ??= new RecaptchaVerifier(auth, recaptchaBox.current, { size: 'invisible' })
      const result = await signInWithPhoneNumber(auth, e164, verifier.current)
      setConfirmation(result)
      setCode('')
      setResendIn(RESEND_SECONDS)
    } catch (err) {
      verifier.current?.clear()
      verifier.current = null
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  async function verify() {
    if (!confirmation) return
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit OTP from the SMS.')
      return
    }
    setError('')
    setBusy(true)
    try {
      await confirmation.confirm(code)
      // AuthProvider takes over from here.
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void (confirmation ? verify() : sendOtp())
  }

  return (
    <FullScreen>
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="mt-1 mb-6 text-sm text-stone-600">
        {confirmation ? `We sent a 6-digit OTP to +91 ${phone}.` : 'Use your mobile number. We will send an OTP by SMS. New clinics start a 30-day free trial.'}
      </p>

      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {!confirmation ? (
          <TextField
            label="Mobile number"
            prefix="+91"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            placeholder="98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            autoFocus
          />
        ) : (
          <TextField
            label="OTP"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className="tracking-[0.4em]"
            autoFocus
          />
        )}

        {error && <Notice tone="error">{error}</Notice>}

        <Button type="submit" full busy={busy}>
          {confirmation ? 'Verify and sign in' : 'Send OTP'}
        </Button>

        {confirmation && (
          <div className="flex items-center justify-between text-sm">
            <Button
              variant="ghost"
              onClick={() => {
                setConfirmation(null)
                setError('')
              }}
            >
              Change number
            </Button>
            <Button variant="ghost" disabled={resendIn > 0 || busy} onClick={() => void sendOtp()}>
              {resendIn > 0 ? `Resend OTP in ${resendIn}s` : 'Resend OTP'}
            </Button>
          </div>
        )}
      </form>
      <div ref={recaptchaBox} />
      <Copyright logo={false} className="mt-8" />
    </FullScreen>
  )
}
