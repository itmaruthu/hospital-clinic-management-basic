# Test plan

Scope: every page of ClinicDesk, with the most detail on the pages this release changes:
the new-patient form (reason, readings, BMI, token in one step), the queue card readings,
the Doctor screen, the pharmacy queue, the expiry date, the expense dropdown, the
specialisation list and the move of prescriptions, expiry and reminders to Plus.

Case types: **P** positive (the normal path works), **N** negative (wrong input or a
forbidden action is refused, with a clear message), **E** edge (limits, empty states, odd but
valid input, plan changes).

Where each case is checked:

| Code | Layer | Where |
|---|---|---|
| U | Unit / component (Vitest) | `src/**/*.test.ts(x)` |
| R | Security rules (Firestore emulator) | `tests/rules/*.rules.test.ts` |
| F | Cloud Functions (emulator) | `tests/functions/*` |
| B | Browser end-to-end (Playwright, emulators) | `tests/e2e/*.e2e.cjs` |
| M | Manual, on a phone-size and a desktop screen | `docs/TEST-REPORT.md` |

How to run: see the README ("Tests"). The browser tests need the emulators and the app
running (`npx firebase emulators:start --only auth,firestore,functions --project demo-clinicdesk`
and `npx vite --mode emulator --port 5173`).

---

## 1. New patient (`/patients/new`)

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| NP-01 | P | From Today → New patient | "Give a token now" is ticked; button says "Register and give token" | B doctor |
| NP-02 | P | From Patients → New patient | "Give a token now" is not ticked; "Register patient" | B doctor |
| NP-03 | P | Name, phone, reason, temperature, BP, height, weight; save | Token given; queue shows reason and "Temp … · BP … · Ht … · Wt … · BMI …" | B doctor |
| NP-04 | P | Height 170, weight 72 typed | BMI 24.9 (Normal) shown live, before saving | B doctor, U vitals |
| NP-05 | P | Sugar with "Fasting" / "Random" / "After food (PP)" | Saved with the kind; shown as "Sugar 210 mg/dL (Fasting)" | U vitals, B doctor |
| NP-06 | E | Token on, every reading blank | Saves; no readings line | B doctor, U vitals |
| NP-07 | E | Second person on the same phone | Own number (P-0002); family list shown under the phone | B doctor, B patients |
| NP-08 | E | Clinic with more than one doctor | "Doctor" choice shown; token goes to that doctor's queue | M |
| NP-09 | N | Temperature 37 (Celsius) | "Enter in °F, e.g. 98.6 (37 °C is 98.6 °F)"; not saved | U vitals, B doctor |
| NP-10 | N | Temperature 89.9 or 110.1 | "Check the temperature (90 to 110 °F)" | U vitals |
| NP-11 | N | BP 80/120 (bottom bigger) | "The top number should be bigger" | U vitals, B doctor |
| NP-12 | N | BP "120", "120-80", 300/80, 120/20 | Format or range message | U vitals |
| NP-13 | N | Sugar 110.5 or 900 | Whole number / range message | U vitals |
| NP-14 | N | Height 5.6 (feet), weight 0, weight "62,5" | Range or format message | U vitals |
| NP-15 | N | Name or phone missing, phone not 10 digits | Required / format message; nothing saved | U PatientForm, B patients |
| NP-16 | E | Limits exactly: 90 °F, 110 °F | Accepted | U vitals |
| NP-17 | N | Readings outside limits sent straight to the database | Refused by the rules | R visits |
| NP-18 | E | Height and weight for a child (age < 18) | BMI number shown, no adult band | U vitals, U QueueCard |

## 2. Today (`/`) and the queue card

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| TQ-01 | P | Find patient → Give token | Next token in that session and doctor | B queue |
| TQ-02 | P | "+ Add temperature, BP, sugar, height, weight" → save | Readings line appears on the card | U QueueCard, B doctor |
| TQ-03 | P | Change readings, clear them all | Saved / removed | U QueueCard, R visits |
| TQ-04 | N | Wrong reading on the card | Message; not saved | U QueueCard |
| TQ-05 | P | Reason for visit with Enter | Saved | U QueueCard, B queue |
| TQ-06 | P | Call in, Mark done, Undo, Cancel with confirm | Status changes; cancel asks first | U QueueCard, B queue |
| TQ-07 | E | Morning / evening switch; tokens start at 1 in each | Separate numbering | R visits, B queue |
| TQ-08 | E | Offline token | "Saved on this device" and syncs later | B offline |

## 3. Doctor (`/doctor`) — new

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| DR-01 | P | Open Doctor from the main menu | Doctor's name as heading; today's patients for the session | B doctor |
| DR-02 | P | Waiting list order | Token order | B doctor |
| DR-03 | P | Reason and readings on each patient | Shown, with BMI | B doctor |
| DR-04 | P | Call in | Patient moves to "With you" | B doctor |
| DR-05 | P | Write prescription → save → ‹ Doctor | Back on the Doctor screen; card says "Prescription ✓" | B doctor |
| DR-06 | P | Consultation done without a prescription | Allowed (prescription is optional); "No prescription entered · Sent to pharmacy" | B doctor |
| DR-07 | P | Consultation done with a prescription | "Prescription: 1 medicine · Sent to pharmacy" | B doctor |
| DR-08 | E | Nobody waiting | "Nobody is waiting." | B doctor |
| DR-09 | E | No tokens in the session | "No patients yet…" message | M |
| DR-10 | E | Undo done | Back to "With you"; done time cleared | R visits, M |
| DR-11 | E | Medicines already given | No "Undo done" (the sale is linked) | M |
| DR-12 | E | Basic plan | Screen works without prescription buttons | B doctor |
| DR-13 | E | Doctor's own login (Pro, several doctors) | Opens on their own queue | B (earlier walkthrough), M |
| DR-14 | E | Cancelled tokens | Not listed | U pharmacyQueue, M |

## 4. Pharmacy (`/pharmacy`) and the pharmacy queue — new

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| PQ-01 | P | Patients marked done | Listed first finished first (not by token) | U pharmacyQueue, B doctor |
| PQ-02 | P | With a prescription → Give medicines | Sale filled from the prescription; after saving, patient leaves the queue | B doctor, B rx |
| PQ-03 | P | No prescription → Enter paper prescription → save → ‹ Pharmacy | Now shows "Give medicines" | B doctor |
| PQ-04 | P | No prescription → Sell directly | Sale linked to the token; patient leaves the queue | U pharmacyQueue, M |
| PQ-05 | P | Not buying → confirm | Patient removed | B doctor, R visits |
| PQ-06 | N | Not buying → Keep | Patient stays | B doctor |
| PQ-07 | E | Prescription written before "done" | Listed (from when it was written) | U pharmacyQueue |
| PQ-08 | E | Sale cancelled | Patient returns to the queue | U pharmacyQueue |
| PQ-09 | E | Just marked done (time not yet from server) | Listed last, then by token | U pharmacyQueue |
| PQ-10 | E | Empty queue | "Nobody waiting…" explanation | U pharmacyQueue, M |
| PQ-11 | E | Basic plan | Queue works; "Give medicines" sells directly; no paper-prescription entry | B doctor |
| PQ-12 | N | "Not buying" with any other value, done time made up | Refused by rules | R visits |

## 5. Prescription (`/visits/:id/rx`)

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| RX-01 | P | Write, save, print, WhatsApp | Saved; view and share | B rx |
| RX-02 | P | Readings shown at the top | "Readings: Temp … · BP …" | B doctor |
| RX-03 | P | Earlier prescriptions shown above the form | List with dates | B rx |
| RX-04 | P | Staff enters for a busy doctor | "Entered by … for Dr …"; rules check the name | R rx, B rx |
| RX-05 | N | Someone else's name in "entered by" | Refused | R rx |
| RX-06 | E | Changed after 24 hours | Refused (stays as given) | R rx |
| RX-07 | E | Plan: Basic refused, Plus and Pro allowed | As stated | R rx, B doctor |
| RX-08 | E | Back link | ‹ Today / ‹ Doctor / ‹ Pharmacy by where it was opened from | B doctor |

## 6. Stock (`/pharmacy/stock`)

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| ST-01 | P | Add medicine with an expiry date from the calendar | Saved; "Exp 15 Jun 2027" in history | B doctor, U stock |
| ST-02 | P | Expiring within 60 days | In "Expiring" with the full date | B doctor, U stock |
| ST-03 | E | Expires today | Not yet expired; tomorrow it is | U stock |
| ST-04 | E | 60 days ahead warned, 61 not | As stated | U stock |
| ST-05 | E | Old month-only records (before this release) | Read as the month's last day; shown as "Jun 2027" | U stock, R stock |
| ST-06 | N | More than 10 years ahead, or more than 1 year back | "Check the expiry year" | U stock, B doctor |
| ST-07 | N | Impossible date (31 April, 29 Feb in a non-leap year) | "Choose the expiry date" / refused by rules | U stock, R stock |
| ST-08 | E | Plan: Basic no stock; Plus has stock and purchase details | As stated | R stock |

## 7. Expenses (`/expenses`, `/expenses/new`)

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| EX-01 | P | Choose from the dropdown (17 types), amount, mode | Saved | U ExpenseForm, B expenses |
| EX-02 | P | Other → details → save | Saved with the details | U ExpenseForm, B doctor, B expenses |
| EX-03 | N | Other without details, or only spaces | "Write what the other expense was for" | U ExpenseForm, B doctor |
| EX-04 | N | No type chosen, no amount, ₹0, future date | Messages; not saved | U ExpenseForm |
| EX-05 | E | Details box shows only for Other; Note hides for Other | As stated | U ExpenseForm |
| EX-06 | N | Unknown type sent straight to the database | Refused by rules | R expenses |
| EX-07 | P | Staff allowed / not allowed by the owner | As set | R expenses, B expenses |

## 8. Settings → Doctors (`/settings/doctors`)

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| DS-01 | P | Specialisation dropdown | 57 specialisations in 5 groups, "Not set" first, "Other (type it)" last | U DoctorForm, B doctor |
| DS-02 | P | Choose one, save | Shown on the doctor | U DoctorForm, B doctor |
| DS-03 | P | Other → type → save | Saved as typed | U DoctorForm |
| DS-04 | N | Other with nothing typed | "Type the specialisation, or choose Not set" | U DoctorForm |
| DS-05 | E | Old typed specialisation not in the list | Opens as Other with its text | U DoctorForm |
| DS-06 | N | Same name as another doctor | Refused | U DoctorForm, U doctors |
| DS-07 | E | Not Pro | Only the main doctor; upsell for more | B (earlier), M |

## 9. Plans (`/plans`)

| ID | Type | Case | Expected | Where |
|---|---|---|---|---|
| PL-01 | P | Comparison table | Prescriptions, expiry/batches/profit, review reminders ticked for Plus and Pro | U tiers, B doctor |
| PL-02 | E | Trial | Every feature | U tiers |
| PL-03 | E | Moving Pro → Plus | Prescriptions stay; more doctors and QR self-token go | U tiers, R doctors |

## 10. Other pages (unchanged in this release, regression)

| Page | Main cases | Where |
|---|---|---|
| Sign-in, sign-up, staff invite and join, access removal | P/N: OTP, required fields, invite, removed staff locked out | B onboarding, R clinic, R security |
| Patients list and patient page | P: search by name/phone/P-no; E: history, prescriptions; N: edit validation | B patients, U PatientForm |
| Bills, dues, payments, cancel with reason | P/N/E: totals, discounts need a reason, part payments, cancel | B billing, R billing, U billing |
| Pharmacy sale | P/N: from prescription, credit, stock count | B pharmacy, R stock |
| Reports, profit, exports, backup | P/E: day close, periods (Pro), CSV | B reports, U reports, U profit |
| Review reminders on Today (Plus) | P/E: late first, WhatsApp text | U rx, M |
| QR self-token (Pro) | P/N/E: daily code, one per phone, limits, doctor choice | F, M |
| Contact us (signed in only) | P: in More; E: not on the public page | U, B (earlier) |
| Admin | P/N: only the admin, mark paid | B admin, R admin |
| Offline | E: token and bill offline, sync later | B offline |
| Accessibility | No axe violations on new screens; keyboard reachable; 44 px targets | M (axe) |
