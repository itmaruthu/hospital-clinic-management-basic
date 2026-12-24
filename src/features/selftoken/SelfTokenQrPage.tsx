import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { saveSelfToken, watchSelfToken, type SelfTokenConfig } from '../../data/selfTokenRepo'
import { clinicDoctors, doctorCredentials } from '../../domain/doctors'
import { newSelfTokenSecret, selfTokenCode, selfTokenUrl } from '../../domain/selfToken'
import { db } from '../../lib/firebase'
import { sessionKeyFor } from '../../lib/session'
import { useLive } from '../../lib/useLive'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { QrImage } from '../billing/UpiQr'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'

/** /self-token: today's waiting-room QR (changes every day), and the owner's on/off. */
export function SelfTokenQrPage() {
  const { clinic, isOwner } = useClinic()
  const { pro } = useFeatures()
  const config = useLive<SelfTokenConfig | null>(db && pro ? `${clinic.id}/selfToken` : null, (set) => watchSelfToken(db!, clinic.id, set))
  const now = useNow()
  const date = sessionKeyFor(now, clinic.sessionSplitHour).date
  const [code, setCode] = useState<{ date: string; secret: string; value: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  useEffect(() => {
    if (!config?.on) return
    let live = true
    void selfTokenCode(config.secret, clinic.id, date).then((value) => live && setCode({ date, secret: config.secret, value }))
    return () => {
      live = false
    }
  }, [config, clinic.id, date])

  if (!pro) {
    return (
      <div className="max-w-xl">
        <h1 className="mb-4 text-xl font-semibold">Patient self-token</h1>
        <ProUpsell title="Patients take their own token">
          Put a QR in the waiting room. Patients scan it, type their name and number, and get a token on their phone. The reception sees it
          in the queue.
        </ProUpsell>
      </div>
    )
  }
  if (config === undefined) return <LoadingScreen />

  async function save(next: SelfTokenConfig, text: string) {
    setBusy(true)
    setMessage(null)
    try {
      await saveSelfToken(db!, clinic.id, next)
      setMessage({ tone: 'success', text })
    } catch (e) {
      setMessage({ tone: 'error', text: friendlyError(e) })
    } finally {
      setBusy(false)
    }
  }

  const ready = config?.on && code && code.date === date && code.secret === config.secret
  const url = ready ? selfTokenUrl(window.location.origin, clinic.id, code.value) : ''
  const longDate = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="max-w-xl">
      <Link to="/" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline print:hidden">
        ‹ Today
      </Link>
      <h1 className="mb-1 text-xl font-semibold print:hidden">Patient self-token</h1>
      <p className="mb-4 text-sm text-stone-600 print:hidden">
        Patients scan this QR in the waiting room and get a token on their phone. It changes every day: show it on a tablet at the
        reception, or print it each morning.
      </p>
      {message && (
        <div className="mb-4 print:hidden">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}

      {!config?.on ? (
        <Card>
          {isOwner ? (
            <>
              <p className="text-sm text-stone-700">
                Limits keep it safe: one token per phone in a session, at most 40 an hour, and yesterday’s QR stops working.
              </p>
              <Button
                className="mt-3"
                busy={busy}
                onClick={() =>
                  void save(
                    { on: true, secret: config?.secret ?? newSelfTokenSecret() },
                    'Self-token is on. Show this QR in the waiting room.',
                  )
                }
              >
                Turn on self-token
              </Button>
            </>
          ) : (
            <p className="text-sm text-stone-700">Self-token is off. The clinic owner can turn it on.</p>
          )}
        </Card>
      ) : (
        <>
          <div className="rounded-lg border border-stone-200 bg-white p-6 text-center print:border-0">
            <p className="text-2xl font-semibold">{clinic.name}</p>
            <p className="mt-1 text-lg">Scan to get your token</p>
            {ready ? (
              <QrImage text={url} label="Scan to get your token" className="mx-auto my-4 w-full max-w-xs" />
            ) : (
              <p className="my-16 text-stone-600">…</p>
            )}
            <p className="text-sm text-stone-600">Valid today, {longDate}</p>
            <ul className="mt-4 space-y-2 border-t border-stone-200 pt-4">
              {clinicDoctors(clinic, pro).map((d) => (
                <li key={d.id}>
                  <p className="font-semibold">{d.name}</p>
                  {doctorCredentials(d) && <p className="text-sm text-stone-700">{doctorCredentials(d)}</p>}
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 print:hidden">
            <Button onClick={() => window.print()}>Print</Button>
            {ready && (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Open the patient page
              </a>
            )}
            {isOwner && (
              <>
                <Button
                  variant="secondary"
                  busy={busy}
                  onClick={() => void save({ on: true, secret: newSelfTokenSecret() }, "New QR made. Today's old QR no longer works.")}
                >
                  Make a new QR
                </Button>
                <Button variant="ghost" busy={busy} onClick={() => void save({ on: false, secret: config.secret }, 'Self-token is off.')}>
                  Turn off
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
