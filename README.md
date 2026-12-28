# MedFlow: Clinic Register & Billing

> Working name; branding to be decided.

A mobile-first, offline-first app for small clinics in India that replaces the paper notebooks
used for the OP register, cash book, dues and pharmacy sales. It is sold as a multi-clinic SaaS.

- Installs as an app on **Android, iPhone, Windows and Mac** (PWA) from one codebase
- Keeps working **without internet** and syncs when back online
- Morning / evening OP sessions, OP vs pharmacy income, cash vs UPI totals

See [docs/ANALYSIS.md](docs/ANALYSIS.md) for the full analysis, decisions, MVP scope and build plan, [docs/PRODUCT-STRATEGY.md](docs/PRODUCT-STRATEGY.md) for positioning, competitors, KPIs, conversion and what still needs validating, and [docs/PILOT.md](docs/PILOT.md) for going live and running the first clinic pilot ([staff guide](docs/STAFF-GUIDE.md) to print).

| Sign in | Clinic sign-up | Services & fees | Staff |
|---|---|---|---|
| <img src="docs/screenshots/login.png" width="180"> | <img src="docs/screenshots/onboarding.png" width="180"> | <img src="docs/screenshots/services.png" width="180"> | <img src="docs/screenshots/staff.png" width="180"> |

| New patient (family on same number) | Search | Patient profile |
|---|---|---|
| <img src="docs/screenshots/patient-new.png" width="220"> | <img src="docs/screenshots/patient-search.png" width="220"> | <img src="docs/screenshots/patient-profile.png" width="220"> |

<img src="docs/screenshots/patients-desktop.png" width="640">

## Public page

Signed-out visitors to `/` see a short public page: who it is for, a day at the clinic (desk, doctor,
pharmacy, lab, fees, day close), what moves from the notebook, the three plans with prices, answers to the
questions clinics ask first, and what it does not do yet. Prices come from `src/domain/tiers.ts`, the same
list the in-app plans use. Both buttons lead to `/signin`, which signs in an existing clinic or starts a new
clinic's 30-day trial. `npm run build` also pre-renders this page into `dist/index.html`
(`scripts/prerender.mjs`), so it appears before any JavaScript loads, and writes `sitemap.xml`. Set
`VITE_SITE_URL` when the app moves to its own domain (it fills the canonical address, link previews,
structured data and sitemap).
`public/robots.txt` lets search engines index only this page.

<img src="docs/screenshots/landing.png" width="220">

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19 + TypeScript + Vite + Tailwind CSS v4 |
| Routing | React Router |
| App install / offline shell | `vite-plugin-pwa` (Workbox service worker + web manifest) |
| Data, auth, sync | Firebase (Firestore with on-device persistent cache, Firebase Auth) |
| Tests / lint | Vitest + Testing Library, oxlint |
| CI | GitHub Actions: lint, test, build on every push |

## Getting started

Requires Node.js 22+ and, for the local Firebase emulators, Java 25+.

### Try it locally (no Firebase account needed)

```bash
npm install
npm run emulators   # terminal 1: local Auth + Firestore
npm run dev:local   # terminal 2: http://localhost:5173
```

Sign in with any Indian mobile number. No SMS is sent: the emulator prints the OTP in terminal 1.

### Connect a real Firebase project

1. Create a project in the [Firebase console](https://console.firebase.google.com/) (Firestore location: `asia-south1`, Mumbai) and add a **Web app**.
2. Enable **Firestore** and **Authentication → Sign-in method → Phone**.
3. Copy `.env.example` to `.env.local` and fill in the web app config values, then `npm run dev`.
4. Deploy the security rules and indexes: `npx firebase deploy --only firestore --project <your-project-id>`.

## How accounts work

- **Owner** signs in with phone OTP and creates the clinic (name, doctor, specialty, UPI ID, evening session time). The specialty loads default services and fees. Every clinic starts on a 30-day free trial.
- **Staff**: the owner invites them by mobile number. When they sign in with that number they join the clinic. Staff can't change settings.
- Owners can turn staff access off at any time; it takes effect immediately on the staff member's device.
## Patient register

- Same fields as the paper register: **mobile number, name, address**, plus optional age (years/months) and gender. **Name and mobile number are required** (family members can share one number).
- Each patient gets a running number: **P-0001, P-0002…**
- Typing a mobile number that's already registered shows **who else is on that number** (families often share one phone), so staff can open the existing record instead of creating a duplicate.
- **Search as you type** by any word of the name, the start of the mobile number, its **last 4 digits**, or the P- number.
- Age is saved as an approximate date of birth, so it stays correct in later years.
- Works offline: patients registered without internet are saved on the phone, are searchable straight away, and sync later.
  If two phones register patients at the same moment *while both are offline*, they can get the same P- number; no record is lost.
- Patients are never deleted (their visits and bills will refer to them).

## OP token queue (Today)

- Tokens restart from **1 in each session** (morning / evening; the evening start time is a clinic setting).
- Give a token three ways: search on the Today screen → **Give token**; **New patient** from the queue (registers and gives a token in one step); or **Give token** on the patient's profile.
- A patient who already has an open token in the session shows **"Has token N"** instead of a button, so nobody gets two by mistake.
- Queue sections: **With doctor → Waiting → Done → Cancelled**, with a big **Call next** button. Every phone and computer of the clinic sees changes live.
- Add a **reason for visit** on any token. Mistakes can be undone (done → waiting, cancelled → restored). Tokens are cancelled, never deleted.
- Patient profiles list all visits.
- Offline: tokens are given from this device's numbering and sync later (the same rare duplicate-number caveat as patient numbers).
  Offline search only finds patients this device has already opened; the app says so.

| Queue on phone | Doctor's desktop | Patient visits |
|---|---|---|
| <img src="docs/screenshots/queue-mobile.png" width="220"> | <img src="docs/screenshots/queue-desktop.png" width="360"> | <img src="docs/screenshots/patient-visits.png" width="220"> |

## Company details

The copyright line ("© M2P Nexus"), contact email and phone numbers are in
`src/config/app.ts` (`COMPANY`). To show the company logo on the public page and the
More page, add the image as `public/brand/company-logo.png` (a wide logo, about 64 px
tall or more, on a transparent or white background). Until the file is there, nothing is
shown in its place.

## Patient self-token (Pro)

A QR in the waiting room lets patients take their own token: they scan it, type their
name and mobile number, and see their token number on their phone. The reception sees
the token in the queue marked "Self, by QR". Turn it on under More → Patient self-token;
show the QR on a tablet at the reception, or print it each morning (it changes daily).

How it stays safe:
- The QR carries a code made from the clinic's secret and today's date, so a photo of
  yesterday's QR doesn't work. The owner can make a new QR at any time.
- Patients never write to the database. Two Cloud Functions (`functions/`, region
  asia-south1) check the code, the plan (trial or Pro) and the limits, then write the token:
  one token per phone per session (the same person again sees the same token), and at
  most 40 self tokens per clinic an hour.
- A patient with the same phone and name is matched to their existing record; otherwise a
  new patient record is made (age and gender can be added at the reception).

What it can't stop: someone in the waiting room with several phone numbers can take a
few tokens. The reception can cancel them, as with any token.

Deploying it (once): run the Deploy workflow with **self-token functions**. Cloud
Functions need the Blaze plan (the project has it) and, the first time, Google Cloud must
switch on the Cloud Functions, Cloud Build, Artifact Registry and Cloud Run APIs. If the
deploy fails saying an API is disabled or permission is denied, the deploy service account
needs more roles; the exact role names are in the failed run's log. Light use stays within
the free monthly allowance of Cloud Functions.

## Billing and payments

- On the Today screen each token has a **Bill** button. The bill starts with the clinic's **Consultation** fee; tap other services from the fee list (Settings → Services), change quantity or price, add an **Other charge** with a description, and give a **discount**.
- Record what was paid now: **Cash, UPI, Card or Other**. *Amount received* starts at the full total; change it for a **part payment**, or tap **Pay later**. Whatever is left is recorded as **due**.
- After saving, the token shows **Paid ₹X** or **Due ₹X**, and the **Collected** tile adds up today's session by mode (e.g. *Cash ₹400 · UPI ₹200*).
- The bill page (bill numbers B-0001, B-0002, …) lets you **receive the balance** later; the patient's profile lists all their bills and the **total due**.
- Money is stored in paise (whole numbers) and **never deleted**. A payment is **cancelled with a reason** and stays visible, struck through. A bill can be cancelled (with a reason) only once it has no payments left. Staff can cancel entries for 12 hours; the owner any time. The security rules check that a bill's *paid* always matches its payments.
- Works offline like tokens (bills sync later, with the same rare duplicate-number caveat).

| New bill | Bill with payments | Queue with paid / due |
|---|---|---|
| <img src="docs/screenshots/bill-new.png" width="220"> | <img src="docs/screenshots/bill-page.png" width="220"> | <img src="docs/screenshots/queue-billing.png" width="220"> |

## Pharmacy sales

- The **Pharmacy** tab shows today's medicine sales, kept apart from OP money: number of sales, sales value, **collected** (by mode) and **on credit**.
- **New sale** asks who is buying: tap one of **today's OP patients**, search any patient, or choose **Walk-in**. From a patient's profile, **+ Pharmacy sale** starts with that patient chosen.
- Most sales are one line, *Medicines* and the amount from the pharmacy's own bill; add more items if wanted. Discount, part payment and pay later work as on OP bills.
- A **walk-in has no patient record, so must pay in full**; to give credit, choose (or register) the patient. The security rules enforce this too.
- Pharmacy sales have their own running numbers (**PH-0001**, …). The Today screen's tile is now **OP collected**, so the two cash books never mix.

## Dues

- **More → Dues** lists everyone who owes money, OP bills and pharmacy sales together, biggest first, with the **total due**, the number of bills and how long it has been owing (30 days or more is shown in red).
- Tap a patient to see each bill and tap **Receive** to collect it; the list updates on every device as soon as it is paid.
- Each bill carries an `open` flag that the security rules keep in step with what is paid, so the list is one quick query however many old bills there are.

| Pharmacy today | New sale | Dues |
|---|---|---|
| <img src="docs/screenshots/pharmacy.png" width="220"> | <img src="docs/screenshots/pharmacy-sale.png" width="220"> | <img src="docs/screenshots/dues.png" width="220"> |

## Expenses

- **More → Expenses** is the clinic's expense book: medicine purchase, supplies, salary, rent, electricity / water, lab / outside tests, repairs, or other (with a note).
- Each entry has an amount, how it was paid (cash / UPI / card / other), the date (today or earlier, never in the future), and optionally who was paid and a note.
- The page shows one day at a time (‹ › to move between days) with the day's total split by payment mode, the **month so far**, and a **by-category** breakdown for the month.
- **Privacy:** the owner sees every expense and who entered it. Staff see only the expenses they entered themselves, so salaries and rent stay with the owner; the security rules enforce this.
- The owner can switch off expense entry for staff (Settings → Staff → *Staff can record expenses*).
- Expenses are never deleted, only cancelled with a reason (staff: their own, within 12 hours; owner: any time). Works offline.

| Expense book |
|---|
| <img src="docs/screenshots/expenses.png" width="220"> |

## Reports (owner only)

- **Reports** shows the **day close** for today, or a summary for yesterday, this week, this month, last month or any dates you choose (up to 92 days at a time).
- Top line: **total collected** (by cash / UPI / card), **expenses**, **net**, and **cash in hand** (cash received − cash spent), the figure to match against the cash drawer.
- **OP**: patients (morning · evening for a single day), billed, collected by mode. **Pharmacy**: sales value, collected by mode. Plus **old dues collected** (money received today for earlier bills, already inside the totals) and what is **still due** on the period's bills.
- For more than one day, a **day-by-day table** with a total row.
- **Share on WhatsApp** opens WhatsApp with a ready summary; **Copy summary text** for any other app.
- **Download day-wise (Excel)** and **Download all entries (Excel)** save CSV files that open in Excel or Google Sheets (every payment and expense, cancelled ones included with their reason). **Print / save as PDF** prints a clean page without the app's menus.
- Staff see a note instead: reports include salaries and other private figures.

| Day close | This month |
|---|---|
| <img src="docs/screenshots/report-day.png" width="220"> | <img src="docs/screenshots/report-month.png" width="220"> |

## Activity log (owner only)

- **More → Activity log** lists every **cancelled payment, bill and expense** (with the amount and reason), **patient detail changes** (what changed, e.g. phone or name), **cancelled or restored tokens**, and **staff and settings changes** — who did it and when. Filter by Money, Patients & tokens, or Staff & settings.
- Entries are written in the same save as the change itself and **can never be edited or deleted**, not even by the owner. For money cancellations the security rules refuse the cancellation unless its log entry is saved with it.

## Backup

- Your data is stored in Google Cloud (Firestore) and, once you switch on the backups below, copied every day.
- **More → Backup** (owner) downloads **everything** — patients, OP tokens, bills, payments, expenses, fee list, staff and the activity log — as one JSON file, plus a **patient list** that opens in Excel. Works even when the plan has lapsed, so a clinic is never locked out of its own records.

**Server-side backups (you, the seller — set up once per Firebase project):**

```bash
# Daily backups, kept for 14 weeks (Firestore scheduled backups)
gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=14w

# Point-in-time recovery: undo mistakes from the last 7 days to the minute
gcloud firestore databases update --database='(default)' --enable-pitr
```

To restore a backup into a new database: `gcloud firestore databases restore --source-backup=BACKUP_NAME --destination-database=restored`.

## Plans and the admin panel (for you, the seller)

- Every new clinic gets a **30-day free trial**. In the **last 7 days** of a trial or paid period, everyone sees a reminder strip. A paid clinic gets **7 days of grace** after its end date; then the app **locks** with a "Renew" screen. A suspended clinic locks at once. Locking never deletes data, and the owner can still download a backup.
- Set `VITE_SUPPORT_PHONE` (your WhatsApp number) so the lock screen and reminder strip show a **Renew on WhatsApp** button with the clinic's name and ID filled in.
- **`/admin`** lists every clinic: name, doctor, specialty, owner phone, join date, patient and bill counts, and plan status, with totals of clinics on trial, paying and locked. Open a clinic to **mark paid until** a date (with a note such as the UPI reference), **extend the trial by 14 days**, **suspend** or **turn back on**. Changes reach the clinic's phones within seconds.
- The admin can see each clinic's profile, staff list and counts, but the security rules **do not let the admin read patients, bills, payments, expenses or the activity log**, and the admin can change only the plan.
- Make yourself admin (sign in to the app once with your phone first):

```bash
gcloud auth login
```

```bash
npm run set-admin -- --project YOUR_PROJECT_ID 9812345678
```

Then open `/admin` and tap **Check again**. Add `--remove` to take admin away. For the local emulator use `--emulator` instead of `--project`.

| Activity log | Admin panel | Plan locked |
|---|---|---|
| <img src="docs/screenshots/activity.png" width="200"> | <img src="docs/screenshots/admin.png" width="320"> | <img src="docs/screenshots/plan-locked.png" width="200"> |

## Working offline

- The installed app opens with no internet (the app itself is cached by a service worker) and everything can be entered as usual: patients, tokens, bills, payments, sales, expenses. Entries are kept on the device even if the app is closed or the phone restarts.
- The header shows **Offline – saving on this device**, then **Syncing…** while entries are being sent after reconnecting, then **Online**.
- `tests/e2e/offline.e2e.cjs` checks this on the real production build: open offline, register a patient and give a token, close and reopen while offline, reconnect, and confirm both reached the server.
- Signing in for the first time needs internet (the OTP SMS). Reports, dues and backup download show what is on the device; the backup button asks for internet so the file is complete.

## Help, feedback and problem reports

- **More → Help & feedback** has a short how-to for everyday tasks (owner-only ones hidden from staff), a box to **send feedback**, a **WhatsApp support** link (when `VITE_SUPPORT_PHONE` is set), and the app version and clinic ID.
- If the app hits an unexpected error, it shows a "Something went wrong — Reload" screen instead of a blank page and sends a **problem report** (error text, screen, app version — never form contents or patient details).
- Feedback and problem reports appear in the **admin panel** tabs. The clinic list also shows **tokens given today** for each clinic, the simplest sign it is really being used.

## Updates

- When a new version is published, open apps show **"A new version of the app is ready" — Update / Later**, so nobody loses a half-filled bill to an automatic reload. Apps also check for updates every hour, since clinics keep them open all day.
- The version (e.g. `0.9.0 (a1b2c3d)`) is shown at the bottom of More and on Help & feedback.
- Publishing: GitHub → Actions → **Deploy** (manual). It runs all tests, then deploys the app, security rules and indexes to your Firebase project. Setup is described at the top of `.github/workflows/deploy.yml` and in [docs/PILOT.md](docs/PILOT.md).

## Security

- Each clinic's data is isolated by Firestore security rules (`firestore.rules`), covered by tests in `tests/rules/`.
- Staff and owner roles, cancellation windows, the activity log and the admin's limits are all enforced by the rules, not only by the screens.
- Plan locking is checked in the app; data stays readable by the clinic so they can always take a backup.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` (includes service worker) |
| `npm run preview` | Serve the production build locally (to test install/offline) |
| `npm test` | Run unit and screen tests |
| `npm run test:rules` | Run security-rules tests on the Firestore emulator (needs Java 25+) |
| `npm run emulators` / `npm run dev:local` | Local Firebase emulators / app connected to them |
| `node tests/e2e/onboarding.e2e.cjs` | End-to-end browser run of sign-up → staff invite → access removal |
| `node tests/e2e/patients.e2e.cjs` | End-to-end browser run of the patient register, search, edit and offline use |
| `node tests/e2e/queue.e2e.cjs` | End-to-end run of the token queue on two devices, sessions and offline tokens |
| `node tests/e2e/billing.e2e.cjs` | End-to-end run of billing: full, part and later payment, cancelling, offline bill |
| `node tests/e2e/pharmacy.e2e.cjs` | End-to-end run of pharmacy sales (patient, walk-in, credit, offline) and the dues list |
| `node tests/e2e/expenses.e2e.cjs` | End-to-end run of the expense book with an owner and a staff phone |
| `node tests/e2e/reports.e2e.cjs` | End-to-end run of the day close, WhatsApp text, Excel downloads and print layout |
| `node tests/e2e/admin.e2e.cjs` | End-to-end run of the activity log, backup download, admin panel and plan lock |
| `node tests/e2e/rx.e2e.cjs` | End-to-end run of prescriptions: write, history, staff entry, pharmacy |
| `node tests/e2e/doctor.e2e.cjs` | End-to-end run of new-patient readings and BMI, the Doctor screen, the pharmacy queue, expiry date, expense Other, specialisations and Plus/Basic access |
| `node tests/e2e/firstuse.e2e.cjs` | End-to-end run of the first-use fixes: receipts, duplicate patients, seen without a bill and No charge |
| `node tests/e2e/getready.e2e.cjs` | Public page plans and prices; the owner's Get your clinic ready list ticking off each step, and Hide |
| `node tests/e2e/landing.e2e.cjs` | Public page pre-rendered (no JavaScript needed), structured data and preview tags, no flash of the page for signed-in users or on `/signin`. Needs a built app: see the file's header |
| `node tests/e2e/staff.e2e.cjs` | End-to-end run of the staff register, attendance, advances, payroll, payslips and Pro access |
| `node tests/e2e/lab.e2e.cjs` | End-to-end run of the lab: tests and prices, menu change, ordering, results with flags, verifying, report, HIV consent and privacy, cancel with bill, Pro access |
| `node tests/e2e/keyboard.e2e.cjs` | End-to-end run of keyboard use on a computer: help, go-to keys, Ctrl+Enter, list keys, skip link, off switch |
| `E2E_BASE_URL=http://localhost:4173 DIST_SW=dist/sw.js node tests/e2e/offline.e2e.cjs` | Offline use of the installed app and the "new version" prompt (run `npx vite build --mode emulator && npx vite preview --port 4173` first) |
| `npm run set-admin -- --project ID PHONE` | Make a login the platform admin (`--emulator` for local, `--remove` to undo) |
| `npm run lint` | Lint |
| `node scripts/generate-icons.cjs` | Re-render PWA icons from `public/favicon.svg` (needs Playwright) |

## Project structure

```
src/
  config/      product constants (name, currency, locale)
  domain/      types, specialty templates, validation
  data/        Firestore reads/writes (clinicRepo, patientRepo, visitRepo, billingRepo, expenseRepo, audit, backupRepo, adminRepo, feedbackRepo, counters)
  features/    auth (login, onboarding, gate), settings (clinic, services, staff, backup), patients, queue, billing, pharmacy, dues, expenses, reports, activity, plan, admin, help
  lib/         firebase setup, formatting (₹, phone), OP session helpers, hooks
  components/  app shell (bottom tabs on phone, sidebar on desktop)
  ui/          buttons, fields, cards, notices
  pages/       More, Not found
firestore.rules  multi-clinic security rules
tests/rules/     security-rules tests (emulator)
tests/e2e/       end-to-end browser scripts
scripts/         icon generator, set-admin
docs/            analysis, pilot playbook, staff guide, screenshots
```
