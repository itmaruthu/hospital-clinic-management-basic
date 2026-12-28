# Test report

## Release 5: public page redesign (28 Dec 2026)

See [PRODUCT-STRATEGY.md](PRODUCT-STRATEGY.md), section 7, for the audit and speed measurements.

| Suite | Result |
|---|---|
| Unit and component | **255 passed** (new: public page who-makes-it and no-fake-proof checks, analytics helper 4) |
| Type check, lint, build (with pre-render) | clean |
| Browser: `landing.e2e.cjs` (new, against a built app) | **13 checks passed** |
| Browser: every other suite, and offline (against the pre-rendered build) | all passed |
| Accessibility (axe, WCAG 2.2 AA) at 360, 768, 1280 px | 0 issues; no horizontal scroll |
| Lighthouse mobile (real throttling) | performance 77–80 → 96; LCP 3.9–4.2 s → 1.6 s; accessibility 100; SEO 100 |

---

## Release 4: public page and Get your clinic ready (27 Dec 2026)

From the first-use review, findings 5 and 6.

| Suite | Result |
|---|---|
| Unit and component | **249 passed** (new: Get ready steps 4; public page plans and "not done yet" 2, replacing the old "no price" test) |
| Type check, lint, build | clean |
| Browser: `getready.e2e.cjs` (new) | **16 checks passed** |
| Browser: every other suite, and offline | all passed |
| Accessibility (axe, WCAG 2.2 AA) | public page (phone and desktop), Get ready card: 0 issues |

Found and fixed while testing: the lab test read the lab list before it had loaded and failed now and then. It now waits for the list.

---

## Release 3: receipts, duplicate patients, seen without a bill (27 Dec 2026)

From the first-use review ([FIRST-USE-REVIEW.md](FIRST-USE-REVIEW.md)), findings 1–3.

| Suite | Result |
|---|---|
| Unit and component (`npx vitest run`) | **244 passed** (new: receipt 6, same name 3, seen without a bill 3) |
| Security rules (`npm run test:rules`) | **104 passed** (new: No charge allowed with reason and own name; refused empty, half-set, under another name, or on a new token) |
| Cloud Functions | 4 passed |
| Type check, lint, build | clean |
| Browser: first-use fixes (`firstuse.e2e.cjs`, new) | **19 checks passed** |
| Browser: every other suite, and offline | all passed |
| Accessibility (axe, WCAG 2.2 AA) | 6 changed screens, 0 issues |

Found and fixed while testing:
- A quick tap on Register (before the number lookup finished) could still make a duplicate. Register now finishes the lookup first.
- The keyboard test expected a patient marked done without a bill under "Done"; it now goes under "Seen, not billed", as intended.

---

## Release 2: staff and payroll, lab, keyboard (24 Dec 2026)

Plan and analysis: [STAFF-LAB-KEYBOARD-PLAN.md](STAFF-LAB-KEYBOARD-PLAN.md). Run against the Firebase emulators and the local app.

| Suite | Command | Result |
|---|---|---|
| Unit and component | `npx vitest run` | **232 passed** (new: staff 21, lab 11, shortcuts 8) |
| Security rules | `npm run test:rules` | 13 files, **102 passed** (new: staff 12, lab 7) |
| Cloud Functions | `npm run test:functions` | **4 passed** |
| Type check, lint | `npx tsc -b`, `npm run lint` | clean, 0 warnings |
| Production build | `npx vite build` | built |
| Browser: staff and payroll (new) | `staff.e2e.cjs` | **27 checks passed** |
| Browser: lab (new) | `lab.e2e.cjs` | **30 checks passed** |
| Browser: keyboard (new) | `keyboard.e2e.cjs` | **17 checks passed** |
| Browser: all earlier suites and offline | every other `tests/e2e/*.e2e.cjs` | all passed |
| Accessibility (axe, WCAG 2.2 AA) | 18 new screens, phone and desktop | 0 issues after fixes |

### Defects found and fixed during testing

| # | Found by | Problem | Fix |
|---|---|---|---|
| 1 | Browser test | Lab results: an error stayed under a box after it was filled, and hid the High/Low warning | Error clears as soon as the box is changed |
| 2 | Browser test | Lab order: the "Results saved" message vanished because the screen reloaded while fetching results | Screen stays in place while results load |
| 3 | Browser test | Keyboard: a patient lost focus when moving from Waiting to With doctor, so the next key did nothing | Every list row can always take focus |
| 4 | Axe | Staff month calendar used table roles without rows; future days were too faint to read | Calendar is a list of days; future days darker |
| 5 | Screenshot review | Phone Lab list: cards ran off the right edge with long test names | Cards can shrink; long names end with "…" |
| 6 | Screenshot review | A black box showed round the page heading after changing screens | Heading still gets focus for screen readers, with no box |
| 7 | Browser test | An older test still opened "More → Staff" for app logins (now "App logins") | Test updated |

---

## Release 1

Release: new-patient readings and token in one step, Doctor screen, pharmacy queue, expiry
date, expense dropdown, specialisation list, and prescriptions / expiry / reminders moved to Plus.
Test plan: [TEST-PLAN.md](TEST-PLAN.md). Run on 24 Dec 2026 against the Firebase emulators
(auth, Firestore, functions) and the local app.

## Automated results

| Suite | Command | Result |
|---|---|---|
| Unit and component | `npx vitest run` | 33 files, **192 passed**, 0 failed |
| Security rules | `npm run test:rules` | 11 files, **83 passed**, 0 failed |
| Cloud Functions | `npm run test:functions` | **4 passed** |
| Type check (app and functions) | `npm run typecheck` | clean |
| Lint | `npm run lint` | 0 errors, 0 warnings |
| Production build | `npm run build` | built, 19 files cached for offline |
| Browser: doctor, pharmacy queue, readings, plans (new) | `node tests/e2e/doctor.e2e.cjs` | **37 checks passed** |
| Browser: onboarding, patients, queue, billing, pharmacy, expenses, reports, admin, prescriptions | `node tests/e2e/<name>.e2e.cjs` | all passed |
| Browser: offline install and update | `offline.e2e.cjs` on the production build | 10 checks passed |

New automated cases in this release:
- `src/domain/vitals.test.ts`: readings checks, °C hint, BP order, limits, BMI and bands, child BMI.
- `src/domain/pharmacyQueue.test.ts`: who is listed, order, cancelled sale, skipped, server time not yet set.
- `src/domain/stock.test.ts`: real dates only (30 Feb refused), 10-year limit, expires today vs tomorrow, 60/61 days, old month-only records.
- `src/features/queue/QueueCard.test.tsx`: add, change, clear readings; wrong readings refused.
- `src/features/settings/DoctorForm.test.tsx`, `src/features/expenses/ExpenseForm.test.tsx`: list, Other, required text.
- `tests/rules/visits.rules.test.ts`: readings saved/cleared/refused; done time must be the server's; "not buying" mark; nobody can create a token already marked.
- `tests/rules/rx.rules.test.ts`, `tests/rules/stock.rules.test.ts`: Basic refused, Plus allowed; full expiry date accepted, impossible date refused.

## Defects found and fixed during testing

| # | Found by | Problem | Fix |
|---|---|---|---|
| 1 | Manual, phone | Pharmacy queue: "Not buying" sat right next to "Give medicines", easy to tap by mistake | "Not buying" moved to the left edge, away from the main button (it also asks to confirm) |
| 2 | Code review while testing | A new patient registered from Today always went to the main doctor's queue | New patient form now has the Doctor choice when there are several doctors |
| 3 | Browser test | Two older browser tests still used the old short expense label "Supplies" | Tests updated to the new label "Supplies (gloves, syringes, cotton)" |

No open defects.

## Manual testing

Done on a phone screen (Pixel 7, 412 px), a narrow phone (360 px) and a desktop (1280 px).

| Area | Checked | Result |
|---|---|---|
| New patient | Long name (35 letters), long reason, all readings; wrong °C and reversed BP show messages under the fields; BMI updates as you type | Pass |
| Today | Readings line wraps under the reason; long name truncated on the card, full on "Call next" | Pass |
| Queue card | Add readings inline, sugar kind, save | Pass |
| Doctor | Waiting / With you / Done groups; child shows BMI without adult band; "Nobody is waiting." | Pass |
| Prescription | Readings shown at top; back link returns to Doctor | Pass |
| Pharmacy queue | Order = finished first; amber note when no prescription; Not buying → Keep / confirm; Sell directly removes the patient | Pass |
| Stock | Calendar date field, hint "As printed on the strip", expiring list shows full date | Pass |
| Expenses | 17 types + Other; Other asks for details | Pass |
| Doctors settings | 57 specialisations in 5 groups; Other shows a text box | Pass |
| Plans | Prescriptions, expiry/profit, review reminders ticked for Plus | Pass |
| Narrow phone 360 px | All 6 bottom-menu items fit (60 px each, no clipped text) | Pass |
| Keyboard | Tab reaches the Doctor-screen buttons with a visible focus ring | Pass |
| Accessibility (axe-core, WCAG 2.2 AA + best practice) | New patient (with and without errors), Today, queue card editor, Doctor (waiting and done), pharmacy queue, add medicine, expense, doctors, plans | **0 violations** |
| Page errors | Whole manual run | None |

## Not covered here

- The live site (clinicdesk-m2pnexus.web.app) cannot be reached from the test machine; check it after deploying.
- Real SMS OTP and real WhatsApp opening on a phone (the emulator stands in for OTP; WhatsApp links are checked as text).
- After merging, deploy **everything**, so the new database rules (readings, done time, "not buying", expense types, full expiry date, Plus access) go live with the app.
