import { ContactDetails } from '../../components/CompanyInfo'
import { useState, type FormEvent } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { APP_NAME, APP_VERSION, SUPPORT_PHONE, supportWhatsAppLink } from '../../config/app'
import { FEEDBACK_MAX, sendFeedback } from '../../data/feedbackRepo'
import { db } from '../../lib/firebase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'

const GUIDE: { q: string; a: string[]; owner?: boolean }[] = [
  {
    q: 'A patient comes in',
    a: [
      'Today → type the mobile number or name in the search box.',
      'If they are new, tap “New patient” — name and mobile number are needed. Family members can share one number.',
      'Tap “Give token”. The token number is for the current session (morning or evening).',
    ],
  },
  {
    q: 'Taking the fee',
    a: [
      'On Today, tap “Bill” on the patient’s token. Pick the services; prices fill in, and you can change them.',
      'Choose Cash, UPI or Card and save. For part payment, change the amount received; the rest becomes a due.',
      '“Pay later” saves the bill with the full amount due.',
    ],
  },
  {
    q: 'Someone pays an old due',
    a: ['More → Dues, open the patient, open the bill and use “Receive payment”.'],
  },
  {
    q: 'Pharmacy sale',
    a: [
      'Pharmacy → New sale. Pick the patient (for credit) or “Walk-in customer” (must pay in full).',
      'Enter the medicines and amounts, then save.',
    ],
  },
  {
    q: 'I made a mistake',
    a: [
      'Open the bill and tap Cancel next to the payment or bill, and write why. Then make a fresh entry.',
      'Staff can cancel their own entries within 12 hours; the owner can cancel any time. Every cancellation is shown to the owner in the Activity log.',
    ],
  },
  {
    q: 'Closing the day',
    a: [
      'Reports → Today shows total collected, expenses and cash in hand. Count the cash drawer and match “Cash in hand”.',
      'Tap “Share on WhatsApp” to send the day close to yourself or the doctor.',
    ],
    owner: true,
  },
  {
    q: 'No internet',
    a: [
      'Keep working. Everything is saved on this phone and sent when the internet comes back — the top bar says “Syncing…” and then “Online”.',
      'Do not sign out or clear the browser data while it says Offline, or unsent entries can be lost.',
    ],
  },
  {
    q: 'Adding staff',
    a: ['More → Staff → enter their name and mobile number. They open the app on their own phone, sign in with that number and tap “Join”.'],
    owner: true,
  },
]

export function HelpPage() {
  const { clinic, member, actor, isOwner } = useClinic()
  const online = useOnlineStatus()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!db) return
    if (!text.trim()) {
      setMessage({ tone: 'error', text: 'Write a few words first.' })
      return
    }
    setBusy(true)
    setMessage(null)
    try {
      const r = await runWrite(sendFeedback(db, clinic, { ...actor, role: member.role }, text), online)
      setText('')
      setMessage({ tone: 'success', text: r === 'synced' ? 'Sent. Thank you.' : 'Saved. It will be sent when you are online.' })
    } catch (err) {
      setMessage({ tone: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Help & feedback" subtitle="How to do common things, and a way to tell us what to improve" />

      <Card title="Quick guide" className="mb-4">
        <div className="-mx-2 divide-y divide-stone-100">
          {GUIDE.filter((g) => isOwner || !g.owner).map((g) => (
            <details key={g.q} className="group px-2 py-1">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-medium">
                {g.q}
                <span aria-hidden className="text-stone-400 transition-transform group-open:rotate-90">
                  ›
                </span>
              </summary>
              <ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-stone-700">
                {g.a.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </Card>

      <Card title="Contact us" className="mb-4">
        <p className="mb-1 text-sm text-stone-700">Stuck, or want someone to show your staff? Call or write to us.</p>
        <ContactDetails />
      </Card>

      <Card title="Tell us what to improve" className="mb-4">
        <form onSubmit={(e) => void submit(e)} noValidate>
          <label htmlFor="feedback" className="mb-1 block text-sm font-medium text-stone-700">
            What is slow, confusing, wrong or missing?
          </label>
          <textarea
            id="feedback"
            rows={4}
            maxLength={FEEDBACK_MAX}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              if (message?.tone === 'error') setMessage(null)
            }}
            placeholder="e.g. I want to print a receipt for the patient"
            className="block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button type="submit" busy={busy}>
              Send feedback
            </Button>
            {SUPPORT_PHONE && (
              <a
                href={supportWhatsAppLink(`Hello, I need help with ${APP_NAME} (${clinic.name}, clinic ID ${clinic.id}, version ${APP_VERSION}).`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-brand-700"
              >
                Chat on WhatsApp ›
              </a>
            )}
          </div>
          {message && (
            <div className="mt-3" aria-live="polite">
              <Notice tone={message.tone}>{message.text}</Notice>
            </div>
          )}
        </form>
      </Card>

      <p className="text-xs text-stone-600" data-version>
        {APP_NAME} {APP_VERSION} · Clinic ID {clinic.id}
      </p>
    </div>
  )
}
