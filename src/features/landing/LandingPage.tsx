import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Copyright } from '../../components/CompanyInfo'
import { APP_NAME, SUPPORT_PHONE, supportWhatsAppLink } from '../../config/app'
import { rupees, TIER_INFO, TIERS, type Tier } from '../../domain/tiers'

/*
 * The public page a clinic sees before signing up. It answers, in order:
 * what this is, who it is for, what changes at the desk, the questions clinics
 * ask before trusting software with their money, and what it does not do.
 * Everything here describes features that exist today: no ratings, customer
 * counts or testimonials, because there are none yet. Prices come from the
 * plan list in tiers.ts, so this page and the in-app plans always agree.
 */

/** A day at the clinic, desk to day close, and which plan each part needs. */
const DAY: { who: string; what: string; plan?: Tier }[] = [
  {
    who: 'Reception',
    what: 'Find or register the patient, take temperature, BP and sugar, give a token. Family members can share one mobile number.',
  },
  {
    who: 'Doctor',
    what: 'Sees who is waiting, with the reason, readings and past visits. Writes the prescription on the phone, printed or sent on WhatsApp.',
    plan: 'plus',
  },
  {
    who: 'Pharmacy',
    what: 'Patients the doctor has finished with appear in the pharmacy queue, with their prescription ready to sell. Medicine stock and expiry, if you want them.',
    plan: 'plus',
  },
  {
    who: 'Lab',
    what: 'Order tests, enter results with High and Low marked, the doctor verifies, and the report goes on WhatsApp.',
    plan: 'pro',
  },
  {
    who: 'Fees',
    what: 'Bills from your fee list in cash, UPI with a QR, or card. Receipts printed or on WhatsApp. Part payments and dues are tracked.',
  },
  {
    who: 'Night',
    what: 'Day close: OP, pharmacy, lab, expenses and cash in hand, shared on WhatsApp. Patients seen without a bill are listed, so no fee is missed.',
  },
]

/** What each plan adds, in a clinic's words. */
const PLAN_POINTS: Record<Tier, string[]> = {
  basic: ['Patients, tokens, bills, dues, receipts', 'Pharmacy sales and expenses', 'Day close on WhatsApp', 'You and 1 staff login'],
  plus: [
    'Everything in Basic',
    'Prescriptions and the Doctor screen to pharmacy',
    'Medicine stock, expiry and profit',
    'Review-visit reminders',
    'Up to 3 staff logins',
  ],
  pro: [
    'Everything in Plus',
    'Lab with reports',
    'Staff attendance and payroll',
    'More than one doctor, QR self-token',
    'Reports for any period and backups',
    'Any number of staff logins',
  ],
}

const NOTEBOOK_TO_APP: [notebook: string, app: string][] = [
  ['S.No', 'Token number. Starts again at 1 for the morning and the evening session.'],
  ['Name, phone, address', 'Patient record with a P-number. Found again by name, mobile number or the last 4 digits.'],
  ['Amount', 'Bill from your fee list. Cash, UPI or card, part payments, and what is still due.'],
  ['Prescription pad', 'Prescriptions saved on the patient, so the last one is there at the next visit (Plus).'],
  ['Pharmacy book', 'Pharmacy sales kept separate from OP. Sales on credit appear under Dues.'],
  ['Totalling at night', 'Day close: OP, pharmacy, expenses and cash in hand. Share it on WhatsApp.'],
]

const QUESTIONS: [question: string, answer: string][] = [
  [
    'What if the internet goes off?',
    'Keep working. Tokens, patients and bills are saved on the phone and sent when the internet is back. The top of the screen shows Offline or Syncing so you know.',
  ],
  [
    'Can staff delete or change money entries?',
    'No. Bills and payments are never deleted. Staff can cancel an entry within 12 hours, and only with a reason. The owner sees every cancellation, with who and why, in the activity log.',
  ],
  [
    'Who can open our clinic’s records?',
    'Only people the owner adds, each signing in with their own mobile number and OTP. The owner can turn a staff member’s access off at any time.',
  ],
  [
    'Can we take our data out?',
    'Yes. The owner can download everything as a backup file, and the patient list as an Excel file, at any time, even after the plan ends.',
  ],
  [
    'Which phone or computer do we need?',
    'A phone or computer with an up-to-date browser, such as Chrome. It opens like a website and can be added to the home screen like an app. Nothing to install from the Play Store.',
  ],
  [
    'Can we give the patient a receipt?',
    'Yes. Every bill and pharmacy sale has a receipt that prints on a small receipt printer or A4, or goes to the patient on WhatsApp.',
  ],
  [
    'How do staff learn it?',
    'The screens use the words of the clinic: token, OP, bill, due. A short how-to guide is inside the app, with a one-page guide you can print for the desk.',
  ],
]

const NOT_YET = [
  'Appointment booking',
  'Inpatient (IP) admissions and beds',
  'GST invoices',
  'Insurance claims',
  'Automatic SMS or WhatsApp messages (you send them with one tap)',
]

function TrialButton() {
  return (
    <Link
      to="/signin"
      className="inline-flex min-h-12 items-center justify-center rounded-lg bg-brand-700 px-6 text-base font-semibold text-white hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
    >
      Start the 30-day free trial
    </Link>
  )
}

export function LandingPage() {
  useEffect(() => {
    document.title = `${APP_NAME} · OP register and billing for small clinics`
  }, [])
  const price = `After the trial, plans are ${rupees(TIER_INFO.basic.monthly)}, ${rupees(TIER_INFO.plus.monthly)} or ${rupees(TIER_INFO.pro.monthly)} a month.`
  return (
    <div className="min-h-full bg-stone-100 text-stone-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 md:px-8">
        <span className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" width={32} height={32} className="h-8 w-8" />
          <span className="text-lg font-semibold text-brand-800">{APP_NAME}</span>
        </span>
        <Link to="/signin" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-brand-700 hover:underline">
          Sign in
        </Link>
      </header>

      <main>
        <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 pt-6 pb-14 md:grid-cols-[1fr_auto] md:px-8 md:pt-12 md:pb-20">
          <div className="max-w-xl">
            <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance md:text-5xl">
              Your clinic’s OP register, doctor’s desk, pharmacy and cash book, on one phone.
            </h1>
            <p className="mt-4 text-lg text-stone-700">
              For clinics in India with a reception desk, one or more doctors, a pharmacy and a small lab. Give tokens, write prescriptions,
              take fees in cash or UPI, and close the day without adding up a notebook. Keeps working when the internet goes off.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <TrialButton />
              {SUPPORT_PHONE && (
                <a
                  href={supportWhatsAppLink(`Hello, I have a question about ${APP_NAME} for my clinic.`)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-12 items-center justify-center rounded-lg border border-stone-300 bg-white px-5 text-base font-semibold text-stone-800 hover:bg-stone-50"
                >
                  Ask a question on WhatsApp
                </a>
              )}
            </div>
            <p className="mt-3 text-sm text-stone-600">Sign up with your mobile number. No card needed. {price}</p>
          </div>

          <figure className="mx-auto w-64 md:w-72">
            <img
              src="/landing/today.webp"
              width={540}
              height={1100}
              alt="The Today screen of a sample clinic: 4 tokens, 3 still to see, ₹400 collected (cash ₹200, UPI ₹200), token 2 next, and the menu: Today, Doctor, Patients, Pharmacy, Reports, More."
              className="w-full rounded-[1.75rem] border-[6px] border-stone-900 bg-white"
              fetchPriority="high"
            />
            <figcaption className="mt-2 text-center text-xs text-stone-600">The Today screen, with sample data</figcaption>
          </figure>
        </section>

        <section aria-labelledby="day" className="border-t border-stone-200 bg-white">
          <div className="mx-auto max-w-5xl px-4 py-12 md:px-8 md:py-16">
            <h2 id="day" className="text-2xl font-semibold tracking-tight">
              A day at your clinic
            </h2>
            <p className="mt-2 max-w-2xl text-stone-700">
              Each person uses their own phone or the desk computer. Everyone sees the same queue, live.
            </p>
            <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {DAY.map((d, n) => (
                <li key={d.who} className="rounded-lg border border-stone-200 p-4">
                  <p className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      <span className="mr-2 text-stone-500 tabular-nums">{n + 1}</span>
                      {d.who}
                    </span>
                    {d.plan && (
                      <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800">
                        {TIER_INFO[d.plan].name}
                        {d.plan === 'plus' ? ' and Pro' : ''}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-sm text-stone-700">{d.what}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="notebook" className="border-y border-stone-200 bg-stone-50">
          <div className="mx-auto max-w-5xl px-4 py-12 md:px-8 md:py-16">
            <h2 id="notebook" className="text-2xl font-semibold tracking-tight">
              What moves from the notebook
            </h2>
            <p className="mt-2 max-w-2xl text-stone-700">The columns you write today, and where they go.</p>
            <table className="mt-6 w-full border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-stone-900 text-sm">
                  <th scope="col" className="w-2/5 py-2 pr-4 font-semibold md:w-1/4">
                    In the notebook
                  </th>
                  <th scope="col" className="py-2 font-semibold">
                    In {APP_NAME}
                  </th>
                </tr>
              </thead>
              <tbody>
                {NOTEBOOK_TO_APP.map(([notebook, app]) => (
                  <tr key={notebook} className="border-b border-stone-200 align-top">
                    <th scope="row" className="py-3 pr-4 font-medium">
                      {notebook}
                    </th>
                    <td className="py-3 text-stone-700">{app}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="plans" className="mx-auto max-w-5xl px-4 py-12 md:px-8 md:py-16">
          <h2 id="plans" className="text-2xl font-semibold tracking-tight">
            Plans
          </h2>
          <p className="mt-2 max-w-2xl text-stone-700">
            Every clinic starts with 30 days free, with every feature. Then choose a plan. Pay yearly and get 2 months free.
          </p>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {TIERS.map((t) => (
              <li
                key={t}
                className={`flex flex-col rounded-lg border bg-white p-5 ${t === 'plus' ? 'border-brand-600 ring-1 ring-brand-600' : 'border-stone-200'}`}
              >
                <h3 className="text-lg font-semibold">{TIER_INFO[t].name}</h3>
                <p className="mt-1 text-sm text-stone-600">{TIER_INFO[t].tagline}</p>
                <p className="mt-4">
                  <span className="text-3xl font-semibold tabular-nums">{rupees(TIER_INFO[t].monthly)}</span>
                  <span className="text-stone-600"> a month</span>
                </p>
                <p className="text-sm text-stone-600">or {rupees(TIER_INFO[t].yearly)} a year</p>
                <ul className="mt-4 space-y-1.5 text-sm">
                  {PLAN_POINTS[t].map((point) => (
                    <li key={point} className="flex gap-2">
                      <span aria-hidden className="text-brand-700">
                        ✓
                      </span>
                      {point}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-stone-600">
            Prices are per clinic. Nothing is charged automatically: you pay only when you choose a plan.
          </p>
        </section>

        <section aria-labelledby="questions" className="mx-auto max-w-5xl px-4 py-12 md:px-8 md:py-16">
          <h2 id="questions" className="text-2xl font-semibold tracking-tight">
            Questions clinics ask first
          </h2>
          <dl className="mt-6 grid gap-x-10 gap-y-6 md:grid-cols-2">
            {QUESTIONS.map(([q, a]) => (
              <div key={q}>
                <dt className="font-semibold">{q}</dt>
                <dd className="mt-1 text-stone-700">{a}</dd>
              </div>
            ))}
            <div>
              <dt className="font-semibold">What does it cost?</dt>
              <dd className="mt-1 text-stone-700">
                The first 30 days are free, with every feature. {price} Nothing is charged automatically.
              </dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="not-yet" className="mx-auto max-w-5xl px-4 pb-12 md:px-8 md:pb-16">
          <h2 id="not-yet" className="text-lg font-semibold">
            What it does not do yet
          </h2>
          <p className="mt-1 text-stone-700">So you can decide if it fits before you sign up:</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {NOT_YET.map((item) => (
              <li key={item} className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-700">
                {item}
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-brand-800 text-white">
          <div className="mx-auto flex max-w-5xl flex-col items-start gap-5 px-4 py-12 md:flex-row md:items-center md:justify-between md:px-8">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Try it with one session</h2>
              <p className="mt-1 text-brand-100">Run tomorrow’s morning OP on the phone and keep the notebook beside it.</p>
            </div>
            <Link
              to="/signin"
              className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-lg bg-white px-6 text-base font-semibold text-brand-800 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Start the 30-day free trial
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-stone-600 md:px-8">
          <span>{APP_NAME} · for small clinics in India</span>
          <Link to="/signin" className="inline-flex min-h-11 items-center font-medium text-brand-700 hover:underline">
            Sign in
          </Link>
        </div>
        <Copyright className="px-4 pb-8" />
      </footer>
    </div>
  )
}
