import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Copyright } from '../../components/CompanyInfo'
import { APP_NAME, COMPANY, SUPPORT_PHONE, supportWhatsAppLink } from '../../config/app'
import { COMPARISON, rupees, TIER_INFO, TIERS, type Tier } from '../../domain/tiers'
import { formatLocalPhone } from '../../lib/format'
import { referrerKind, track } from '../../lib/track'

/*
 * The public page a clinic sees before signing up (docs/PRODUCT-STRATEGY.md, sections 2 and 7).
 * It answers, in order: what this is and who it is for, what changes at the clinic, what it costs,
 * the questions clinics ask before trusting software with their money, who makes it, and what it
 * does not do. Design: a neatly kept register (ruled rows, a margin column), not a card grid.
 *
 * Everything here is true today. No ratings, customer counts, logos or testimonials, because there
 * are none yet. Prices and plan contents come from tiers.ts, so this page and the app always agree.
 * The page is also rendered to static HTML at build time (scripts/prerender.mjs), so it must not
 * read the browser during render.
 */

/** A day at the clinic, desk to day close: what MedFlow does, the plan it needs, and what it replaces. */
const DAY: { who: string; what: string; replaces: string; plan?: Tier }[] = [
  {
    who: 'Reception',
    what: 'Find the patient by name, mobile number or P-number, or register them. Take temperature, BP and sugar. Give the token. Families can share one number.',
    replaces: 'the OP notebook: S.No, name, phone, address',
  },
  {
    who: 'Doctor',
    what: 'Sees who is waiting with their reason, readings and past visits. Writes the prescription on the phone, printed or sent on WhatsApp.',
    replaces: 'the prescription pad and old case sheets',
    plan: 'plus',
  },
  {
    who: 'Pharmacy',
    what: 'Patients the doctor has finished with appear in the pharmacy queue with their prescription. Stock, batches and expiry if you want them.',
    replaces: 'the pharmacy book and stock register',
    plan: 'plus',
  },
  {
    who: 'Lab',
    what: 'Order tests, enter results with High and Low marked, the doctor verifies, and the report goes on WhatsApp.',
    replaces: 'the lab register and handwritten reports',
    plan: 'pro',
  },
  {
    who: 'Fees',
    what: 'Bills from your fee list in cash, UPI with a QR, or card. Part payments and dues. Receipts printed or on WhatsApp.',
    replaces: 'the amount column and the receipt book',
  },
  {
    who: 'Night',
    what: 'Day close: OP, pharmacy, lab, expenses and cash in hand, shared on WhatsApp. Patients seen without a bill are listed, so no fee is missed.',
    replaces: 'totalling the notebook by hand',
  },
]

const QUESTIONS: [question: string, answer: string][] = [
  [
    'What if the internet goes off?',
    'Keep working. Tokens, patients and bills are saved on the phone and sent when the internet is back. The top of the screen shows Offline or Syncing so you know.',
  ],
  [
    'Can staff delete or change money entries?',
    'No. Bills and payments are never deleted. Staff can cancel an entry within 12 hours, and only with a reason. The owner sees every cancellation, with who and why, and every patient seen without a bill.',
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
    'How do staff learn it?',
    'The screens use the words of the clinic: token, OP, bill, due. The owner gets a five-step set-up list, there is a how-to guide inside the app, and a one-page guide to print for the desk.',
  ],
  [
    'Can we give the patient a receipt?',
    'Yes. Every bill and pharmacy sale has a receipt that prints on a small receipt printer or A4, or goes to the patient on WhatsApp.',
  ],
  [
    'Which plan should we choose?',
    'You don’t have to choose now. The 30-day trial has everything. At the end, pick the plan that has what you used. Nothing is charged automatically.',
  ],
]

const NOT_YET = [
  'Appointment booking',
  'Inpatient (IP) admissions and beds',
  'GST invoices',
  'Insurance claims',
  'Messages that send by themselves (you send them with one tap)',
  'Tamil on screen',
]

const BUTTON =
  'inline-flex min-h-12 items-center justify-center rounded-lg px-6 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2'
const PRIMARY = `${BUTTON} bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 focus-visible:outline-brand-600`
const SECONDARY = `${BUTTON} border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 active:bg-stone-100 focus-visible:outline-brand-600`
const TEXT_LINK = 'font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800'

function TrialButton({ position, className = PRIMARY }: { position: 'hero' | 'plans' | 'footer'; className?: string }) {
  return (
    <Link to="/signin" className={className} onClick={() => track({ event: 'trial_cta_click', position })}>
      Start the 30-day free trial
    </Link>
  )
}

function Section({
  id,
  title,
  intro,
  children,
  className = '',
}: {
  id: string
  title: string
  intro?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`scroll-mt-4 ${className}`}>
      <div className="mx-auto max-w-5xl px-4 py-12 md:px-8 md:py-16">
        <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight md:text-3xl">
          {title}
        </h2>
        {intro && <p className="mt-2 max-w-2xl text-stone-700">{intro}</p>}
        {children}
      </div>
    </section>
  )
}

function PlanBadge({ plan }: { plan: Tier }) {
  return (
    <span className="rounded bg-brand-50 px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-brand-800">
      {plan === 'plus' ? 'Plus and Pro' : 'Pro'}
    </span>
  )
}

/** The day at the clinic as a ruled register: who in the margin, what MedFlow does, what it replaces. */
function DayRegister() {
  return (
    <ol className="mt-8 border-t-2 border-stone-900">
      {DAY.map((d) => (
        <li key={d.who} className="grid gap-x-6 gap-y-1 border-b border-stone-200 py-4 sm:grid-cols-[9rem_1fr]">
          <p className="flex items-center gap-2 font-semibold sm:flex-col sm:items-start sm:border-r-2 sm:border-brand-200 sm:pr-4">
            {d.who}
            {d.plan && <PlanBadge plan={d.plan} />}
          </p>
          <div>
            <p className="text-stone-800">{d.what}</p>
            <p className="mt-1 text-sm text-stone-600">Replaces {d.replaces}.</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

function Included({ value }: { value: boolean | string }) {
  if (typeof value === 'string') return <span className="text-sm font-medium">{value}</span>
  return value ? (
    <>
      <span aria-hidden className="text-lg font-semibold text-brand-700">
        ✓
      </span>
      <span className="sr-only">Included</span>
    </>
  ) : (
    <>
      <span aria-hidden className="text-stone-400">
        –
      </span>
      <span className="sr-only">Not included</span>
    </>
  )
}

/** Rows every plan has are said once, above the table, so the table shows only what differs. */
const IN_EVERY_PLAN = COMPARISON.filter((row) => TIERS.every((t) => row.values[t] === true)).map((row) => row.label)
const DIFFERENCES = COMPARISON.filter((row) => !TIERS.every((t) => row.values[t] === true))

/** One comparison table instead of three cards: easier to compare, and it reads the plan list the app uses. */
function PlansTable() {
  // Sticky plan names and prices, so a long table on a phone never loses its columns.
  const sticky = 'sticky top-0 z-10 bg-stone-100 shadow-[inset_0_-2px_0_var(--color-stone-900)]'
  return (
    <div className="mt-8">
      <p className="max-w-3xl text-stone-800">
        <strong className="font-semibold">In every plan:</strong> {IN_EVERY_PLAN.join('; ')}.
      </p>
      <table className="mt-6 w-full table-fixed border-collapse text-left">
        <caption className="sr-only">What each plan includes, with monthly and yearly prices</caption>
        <colgroup>
          <col />
          {TIERS.map((t) => (
            <col key={t} className="w-[4.5rem] sm:w-36" />
          ))}
        </colgroup>
        <thead>
          <tr className="align-bottom">
            <th scope="col" className={`${sticky} pt-2 pb-3 text-sm font-normal text-stone-600`}>
              Per clinic
            </th>
            {TIERS.map((t) => (
              <th key={t} scope="col" className={`${sticky} px-1 pt-2 pb-3 text-center font-normal sm:px-2`}>
                <span className="block text-base font-semibold sm:text-lg">{TIER_INFO[t].name}</span>
                <span className="block text-lg font-semibold tabular-nums sm:text-2xl">{rupees(TIER_INFO[t].monthly)}</span>
                <span className="block text-xs text-stone-600">a month</span>
                <span className="mt-1 block text-xs text-stone-600 tabular-nums">
                  <span className="sm:hidden">{rupees(TIER_INFO[t].yearly)}/yr</span>
                  <span className="hidden sm:inline">or {rupees(TIER_INFO[t].yearly)} a year</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {DIFFERENCES.map((row) => (
            <tr key={row.label} className="border-b border-stone-200">
              <th scope="row" className="py-2.5 pr-2 text-sm font-normal text-stone-800 sm:text-base">
                {row.label}
              </th>
              {TIERS.map((t) => (
                <td key={t} className="px-1 py-2.5 text-center sm:px-2">
                  <Included value={row.values[t]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-xl text-stone-700">
          <strong className="font-semibold text-stone-900">Every clinic starts with the same 30-day trial, with everything.</strong> Choose
          a plan at the end. Pay yearly and get 2 months free. Nothing is charged automatically.
        </p>
        <TrialButton position="plans" className={`${PRIMARY} shrink-0`} />
      </div>
    </div>
  )
}

function WhoMakesIt() {
  const contact = 'inline-flex min-h-11 items-center font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800'
  return (
    <div className="mt-8 grid gap-8 border-t-2 border-stone-900 pt-6 md:grid-cols-[1fr_18rem]">
      <div className="max-w-2xl space-y-3 text-stone-800">
        <p>
          {APP_NAME} is made by <strong className="font-semibold">{COMPANY.name}</strong>, a technology company in {COMPANY.place} that
          builds software for small businesses.
        </p>
        <p>
          We made it for clinics that still run on a notebook: one screen for the desk, the doctor, the pharmacy and the lab, that keeps
          working when the internet goes off. Call or write to us before you start, or at any time during the trial.
        </p>
        <p className="text-stone-600">
          <span lang="ta">வேரிலிருந்து வெற்றிவரை</span> · From roots to success
        </p>
      </div>
      <dl className="space-y-1 text-sm">
        <div>
          <dt className="text-stone-600">Phone</dt>
          {COMPANY.phones.map((p) => (
            <dd key={p}>
              <a href={`tel:+91${p}`} className={contact} onClick={() => track({ event: 'contact_click', channel: 'phone' })}>
                +91 {formatLocalPhone(p)}
              </a>
            </dd>
          ))}
        </div>
        <div>
          <dt className="text-stone-600">Email</dt>
          <dd>
            <a href={`mailto:${COMPANY.email}`} className={contact} onClick={() => track({ event: 'contact_click', channel: 'email' })}>
              {COMPANY.email}
            </a>
          </dd>
        </div>
        {SUPPORT_PHONE && (
          <div>
            <dt className="text-stone-600">WhatsApp</dt>
            <dd>
              <a
                href={supportWhatsAppLink(`Hello, I have a question about ${APP_NAME} for my clinic.`)}
                target="_blank"
                rel="noreferrer"
                className={contact}
                onClick={() => track({ event: 'contact_click', channel: 'whatsapp' })}
              >
                Ask a question on WhatsApp
              </a>
            </dd>
          </div>
        )}
      </dl>
    </div>
  )
}

export function LandingPage() {
  useEffect(() => {
    document.title = `${APP_NAME} · OP register, billing, pharmacy and lab for small clinics`
    track({ event: 'landing_view', referrer: referrerKind(document.referrer, window.location.search) })
  }, [])
  const prices = TIERS.map((t) => rupees(TIER_INFO[t].monthly))
  const priceLine = `After the trial, plans are ${prices[0]}, ${prices[1]} or ${prices[2]} a month.`
  return (
    <div className="min-h-full bg-stone-100 text-stone-900">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 md:px-8">
        <span className="flex items-center gap-2">
          <img src="/favicon.svg" alt="" width={32} height={32} className="h-8 w-8" />
          <span className="text-lg font-semibold text-brand-800">{APP_NAME}</span>
        </span>
        <nav aria-label="Page" className="flex items-center gap-1">
          <a
            href="#plans"
            className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-stone-700 hover:text-brand-800"
            onClick={() => track({ event: 'plans_cta_click', position: 'header' })}
          >
            Plans
          </a>
          <Link to="/signin" className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-5xl items-center gap-10 px-4 pt-6 pb-14 md:grid-cols-[1fr_auto] md:px-8 md:pt-12 md:pb-20">
          <div className="max-w-xl">
            <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance md:text-4xl lg:text-5xl">
              Your clinic’s OP register, doctor’s desk, pharmacy and cash book, on one phone.
            </h1>
            <p className="mt-4 text-lg text-stone-700">
              For clinics in India with a reception desk, a pharmacy and one or more doctors. Tokens, prescriptions, fees in cash or UPI,
              and the day close without adding up a notebook, even when the internet goes off.
            </p>
            {/* Side by side when there is room; stacked beside the picture on tablets, so labels never wrap. */}
            <div className="mt-7 flex flex-col gap-3 whitespace-nowrap sm:flex-row sm:items-center md:flex-col md:items-stretch lg:flex-row lg:items-center">
              <TrialButton position="hero" />
              <a href="#plans" className={SECONDARY} onClick={() => track({ event: 'plans_cta_click', position: 'hero' })}>
                See plans and prices
              </a>
            </div>
            <p className="mt-3 text-sm text-stone-600">Sign up with your mobile number. No card needed. {priceLine}</p>
            <p className="mt-1 text-sm text-stone-600">
              Made in Madurai by{' '}
              <a href="#who" className={TEXT_LINK}>
                {COMPANY.name}
              </a>
              .
            </p>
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

        <Section
          id="day"
          title="A day at your clinic"
          intro="Each person uses their own phone or the desk computer. Everyone sees the same queue, live. Here is what moves from the notebook."
          className="border-t border-stone-200 bg-white"
        >
          <DayRegister />
        </Section>

        <Section
          id="plans"
          title="Plans and prices"
          intro="One price per clinic, not per doctor. Basic covers the desk and the money; Plus adds the doctor’s desk and medicine stock; Pro adds the lab, staff and payroll, and more doctors."
        >
          <PlansTable />
        </Section>

        <Section id="questions" title="Questions clinics ask first" className="border-t border-stone-200 bg-white">
          <dl className="mt-8 grid gap-x-10 border-t-2 border-stone-900 md:grid-cols-2">
            {QUESTIONS.map(([q, a]) => (
              <div key={q} className="border-b border-stone-200 py-4">
                <dt className="font-semibold">{q}</dt>
                <dd className="mt-1 text-stone-700">{a}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="who" title={`Who makes ${APP_NAME}`}>
          <WhoMakesIt />
        </Section>

        <Section
          id="not-yet"
          title="What it does not do yet"
          intro="So you can decide if it fits before you sign up."
          className="border-t border-stone-200"
        >
          <ul className="mt-4 grid list-disc gap-x-10 gap-y-1 pl-5 text-stone-700 sm:grid-cols-2">
            {NOT_YET.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Section>

        <section aria-labelledby="try-title" className="bg-brand-800 text-white">
          <div className="mx-auto flex max-w-5xl flex-col items-start gap-5 px-4 py-12 md:flex-row md:items-center md:justify-between md:px-8">
            <div>
              <h2 id="try-title" className="text-2xl font-semibold tracking-tight">
                Try it with one session
              </h2>
              <p className="mt-1 text-brand-100">Run tomorrow’s morning OP on the phone and keep the notebook beside it.</p>
            </div>
            <TrialButton
              position="footer"
              className={`${BUTTON} shrink-0 bg-white text-brand-800 hover:bg-brand-50 active:bg-brand-100 focus-visible:outline-white`}
            />
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-stone-600 md:px-8">
          <span>
            {APP_NAME} · for small clinics in India · {COMPANY.place}
          </span>
          <Link to="/signin" className="inline-flex min-h-11 items-center font-medium text-brand-700 hover:underline">
            Sign in
          </Link>
        </div>
        {/* No logo image here: it is pre-rendered, and the logo file is optional (see CompanyInfo). */}
        <Copyright logo={false} className="px-4 pb-8" />
      </footer>
    </div>
  )
}
