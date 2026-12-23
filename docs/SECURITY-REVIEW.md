# ClinicDesk security review

Date: 22 Dec 2026. Scope: the code on `claude/great-franklin-1474ym` (commit 1b02054): Firestore rules, sign-in,
staff access, money records, exports, offline storage, hosting and the build/deploy pipeline.

**Update, same day:** gaps 1, 3, 7 and the discount reason from 2 are fixed and covered by tests (see
"Fixed" below). The rest are open.

Method: line-by-line reading of `firestore.rules` and the client code, plus the existing 57 rules tests. The
gaps below come from reading the rules; none has been exploited against a live project. There is no live
project yet, so console settings (App Check, budgets, SMS region, backups) could not be checked.

## What is already strong

- **Clinic isolation.** Every read and write needs an *active* member record in that clinic. Turning a staff
  member off cuts their access on the next request, even on a phone that is still signed in.
- **Money can't be erased.** Bills, payments, expenses, patients and the activity log can never be deleted.
  A bill's `paid` must equal its payments, in the same batch. Cancelling needs a reason and writes a fixed-id
  log entry that can't be skipped. Staff can only cancel within 12 hours.
- **Roles.** Only owners change settings, fees and staff. Only the platform admin (a custom claim set with the
  service account) changes a plan. Owners can't change their own role, so a clinic can't lose its last owner.
- **Staff invites** are bound to the verified phone number from the OTP, not to anything the user types.
- **Expenses** (salaries, rent) are hidden from staff except the ones they entered.
- **CSV exports** neutralise text that Excel would run as a formula (CSV injection).
- **No card or bank data** is handled, so PCI-DSS does not apply today.
- **Web:** React escapes all output; no `innerHTML` or `eval`. Hosting sends `nosniff`, `X-Frame-Options: DENY`
  (no clickjacking), a referrer policy and a permissions policy. `npm audit`: 0 known vulnerabilities.

## Gaps, highest risk first

| # | Gap | Who could exploit it | Impact | Fix | Effort |
|---|---|---|---|---|---|
| 1 | **Patient data stays on the phone after sign-out.** Sign-out ends the Firebase session but leaves the offline copy (IndexedDB, up to ~40 MB of patients and bills) in the browser. | Anyone who later uses that browser, e.g. a shared or second-hand phone | Patient names, phones, addresses and bills readable with browser tools | On sign-out, call `terminate()` then `clearIndexedDbPersistence()` and reload. Warn if unsynced entries exist first. | Small |
| 2 | **Staff can set any discount, up to 100%.** Rules check `total = subtotal − discount` but not who gave it or why, and the line items aren't checked against the subtotal. | A dishonest staff member | Takes ₹200 cash, records ₹0 after "discount". The classic leak this app is meant to stop. | Require a discount reason; owner-only above a limit the owner sets; show discounts in the day close and activity log; check subtotal = sum of items in rules. | Medium |
| 3 | **Entry dates are chosen by the device.** A payment's or expense's `date` and `session` can be any day; only `createdAt` is server time. | Staff, via a modified client or the phone's clock | Moves money between days, so a day close that was checked can change afterwards | In rules, require `date` to be within a day of `request.time` (Indian time). Reports already have `createdAt` to compare. | Small |
| 4 | **SMS cost abuse (SMS pumping).** Anyone can request OTPs to Indian numbers. On Blaze each SMS is billed. | Bots | A large SMS bill | Firebase console: SMS region policy India only (in PILOT.md); turn on **App Check** with reCAPTCHA Enterprise; set a **budget alert**; Identity Platform's per-IP SMS quota. | Small (console) |
| 5 | **No App Check.** Any script with a valid login can call Firestore directly, skipping the app. The rules still apply, so this is about automation and cost, not reading other clinics. | Bots, curious users | Junk sign-ups and clinics, write and read costs | Add App Check (reCAPTCHA Enterprise for web) and enforce it for Firestore and Auth. | Small |
| 6 | **The GitHub service-account key is the master key.** It can deploy rules and read every clinic. Anyone who can push to `master` or run the Deploy workflow, or a compromised Action, can use it. Actions are pinned to tags, not commit hashes. | Anyone with write access to the repo; a supply-chain compromise | All clinics' data | Branch protection on `master` (review required); a GitHub **environment** with required approval for Deploy; pin Actions to commit SHAs; better, replace the JSON key with **Workload Identity Federation** (no stored key). Rotate the key if it is ever exposed. | Small–medium |
| 7 | **The plan lock is only in the app.** Rules don't check `plan`, so a locked clinic could keep writing via the API. | A technical clinic owner | Lost revenue, not lost data | Add a plan check to writes in rules (allow reads and backup when locked). | Small |
| 8 | **Some changes aren't forced into the activity log.** Payment, bill and expense cancellations are enforced. Patient edits (name, phone) and token cancel/restore are logged by the app but rules don't require it. | Staff with a modified client | Silent edits to patient records | Same fixed-id log pattern as cancellations, or accept and document it. | Small |
| 9 | **No lock on an unattended phone.** Sign-in lasts until signed out. A lost or unattended desk phone opens straight into the clinic. | Anyone who picks up the phone | Full access for that member's role | Short term: owner deactivates the member (instant). Later: optional 4-digit app PIN after inactivity, and owner-triggered "sign out everywhere" (revoke tokens with the Admin SDK). | Medium |
| 10 | **Error reports may contain personal data.** `problems` takes a message and stack from any signed-in user, even without a clinic. Error text can include a patient name. | Spam; accidental | Personal data in the admin area; junk writes | Require clinic membership; strip digits and names from messages; set a retention period. | Small |
| 11 | **No Content-Security-Policy header.** Low risk today (React escapes output), but it is the main defence if an XSS bug is ever added. | — | Defence in depth | Add a CSP allowing `self` plus Google's Firebase and reCAPTCHA hosts; test sign-in on staging first. | Small |
| 12 | **Bill numbers can repeat.** `billNo` is checked for format but not tied to the counter. | A modified client | Confusing records, not loss | Check `billNo` against the counter in the same batch. | Small |

## Legal and process gaps (India, DPDP Act 2023)

Patients' names, phones, addresses, ages and visits are personal data. Health context makes it sensitive.
Under the DPDP Act the **clinic is the Data Fiduciary** and ClinicDesk is the **Data Processor**. None of this
is legal advice; have a lawyer review before charging clinics.

| Gap | Needed |
|---|---|
| No privacy policy or terms on the public page | Privacy policy (what is stored, where, for how long, who can see it) and terms of service |
| No contract with clinics about data | A short data processing agreement: ClinicDesk processes only on the clinic's instructions, keeps it secure, reports breaches, returns or deletes it at the end |
| No way to erase a patient | DPDP gives a right to erasure, while medical-record practice expects long retention. Decide a policy; add owner-only "anonymise patient" |
| No breach plan | Who is told, how fast (the Data Protection Board and affected people), and how |
| Region not yet chosen | Create Firestore in **asia-south1 (Mumbai)**; it can't be changed later |
| Backups | Daily backups + 7-day point-in-time recovery (steps in PILOT.md). Test one restore before the pilot |
| Admin access | Keep the admin claim on one account; use a Google account with 2-step verification for Firebase and GitHub |

## When UPI collection is added

- Never trust the phone to say a payment succeeded. Mark "paid" only from the payment gateway's **signed
  webhook**, processed in a Cloud Function, not in the browser.
- Keep gateway keys only on the server (Secret Manager), never in `VITE_` variables, which are public.
- Make webhook handling idempotent (the same event can arrive twice) and match the amount to the bill.
- A static UPI QR with the clinic's own UPI ID needs no gateway, but then the app can't confirm payment;
  staff still mark it by hand, so gap 2 and 3 matter even more.

## Fixed

| Gap | What changed | Tested by |
|---|---|---|
| 1. Data left after sign-out | Sign-out deletes the browser's offline copy and reloads. If entries haven't synced, it asks first, because signing out would lose them. | `src/lib/firebase.signout.test.ts`; e2e onboarding checks the browser's stored records are gone |
| 2. Discounts (part) | A discount needs a reason (form and rules). Day close lists every discounted bill with its reason; total discounts are in the WhatsApp summary; the bill shows the reason. Still open: an owner-set limit for staff, and subtotal = sum of items in rules. | `tests/rules/security.rules.test.ts`, `BillForm.test.tsx`, `reports.test.ts` |
| 3. Backdated entries | Rules check dates against server time in Indian time: bills and payments today or up to 2 days back (time for offline entries to sync), never a future day. Staff expenses up to 7 days back; owners any past day. | `tests/rules/security.rules.test.ts` |
| 7. Plan lock | Rules refuse new or changed patients, tokens, bills, payments, expenses and log entries when the trial has ended, a paid plan is past its 7-day grace, or the clinic is suspended (plus 1 day for offline sync). Reading and downloading still work. | `tests/rules/security.rules.test.ts` |

Known trade-off of 3 and 7: an entry made offline reaches the server only when the phone reconnects. If a phone
stays offline more than 2 days (or past the lock), the server refuses those entries when they arrive. The
header shows Offline / Syncing, and sign-out warns about unsynced entries.

## Recommended order

1. ~~Before the pilot (code): gaps 1, 3, 7, and a discount reason (part of 2).~~ Done.
2. Before the pilot (console, ~1 hour): App Check, budget alert, SMS region, backups, branch protection and a
   Deploy approval (4, 5, 6).
3. Before charging money: privacy policy, terms, data processing agreement, breach plan.
4. Next: full discount controls (2), log enforcement (8), CSP (11), error-report clean-up (10), app PIN (9).
