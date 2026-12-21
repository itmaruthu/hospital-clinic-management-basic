# Small Clinic Management App: Analysis Before Building

## 1. The problem

Small clinics (1–3 doctors, 1–2 staff) usually run on paper notebooks:

| Notebook | What gets written | What goes wrong |
|---|---|---|
| **Patient register** | Token no., date, name, age, sex, phone, village/area, complaint, fee | Finding a returning patient means flipping pages; no visit history |
| **Cash book** | Money received, by whom, how (cash/UPI) | Totals worked out by hand, mistakes, no split by doctor or service |
| **Credit / dues book** | Patients who will "pay later" | Dues get forgotten and nobody follows them up |
| **Expense book** | Rent, salary, medicine purchases, electricity | Profit is never known |
| *(sometimes)* Medicine stock book | Medicines bought and given out | Stock runs out without warning, expiries are missed |

**The goal:** replace these notebooks with a phone app that is **faster than writing**, works **without internet**, and gives the doctor or owner **daily and monthly totals with no effort**.

> The main thing to get right: if registering a patient takes longer than writing in the notebook (about 20–30 seconds), staff will go back to paper. Every screen has to be designed for speed.

---

## 2. Users and roles

| Role | Typical person | Can do |
|---|---|---|
| **Owner / Doctor** | Clinic owner | Everything: reports, settings, staff, edit or cancel any entry |
| **Receptionist / Staff** | Front desk, compounder | Register patients, issue tokens, take payments, add expenses (if allowed) |
| **Doctor (non-owner)** *(later)* | Visiting doctor | See own queue and own collections, write notes or prescriptions |

---

## 3. Feature scope

### MVP (Phase 1): replaces the notebooks
1. **Login and clinic setup**: clinic name, address, logo, consultation fee, staff accounts.
2. **Patient registration**
   - Fields: name, phone, age/DOB, gender, area/address, optional notes
   - Auto patient ID (for example `CL-0001`)
   - **Search by phone or name** as you type. A returning patient is found in about 2 seconds.
3. **Daily visit / token queue**
   - Token numbers that start from 1 again each day
   - Status: Waiting → With Doctor → Done (or Cancelled)
   - Reason for visit / complaint (short text)
4. **Billing and payments**
   - Fee master list (Consultation, Injection, Dressing, ECG, and so on, each with a default price)
   - Bill = one or more items, an optional discount, and a total
   - Payment modes: **Cash / UPI / Card / Other**, with **part payment** allowed
   - Unpaid balance goes to **Dues** automatically
5. **Dues (credit) tracking**: list of patients who owe money, record a later payment, total outstanding.
6. **Expenses**: category, amount, mode, note, date.
7. **Reports**
   - **Day close**: total patients, collection by mode (cash vs UPI), expenses, net. This replaces the cash book page.
   - Date-range summary (weekly/monthly), collection by service, dues summary
   - Export to **Excel/PDF**, share on WhatsApp
8. **Patient history**: all past visits, bills and payments for a patient.

### Phase 2: valuable additions
- Simple **prescription** writing, printed or shared as a PDF on WhatsApp
- **Printable receipt** (Bluetooth thermal printer or PDF)
- **Appointments / booking** for later dates
- **WhatsApp/SMS** messages: token number, follow-up reminder, dues reminder
- **Medicine / stock inventory** with low-stock and expiry alerts
- Multiple doctors with collections split by doctor
- Language options (English + local language)

### Phase 3: later or optional
- Lab test orders and results
- Patients booking online by themselves
- Multiple branches
- GST invoices, accounting export (Tally)
- ABDM / ABHA health ID integration (India)

---

## 4. Non-functional requirements

| Area | Requirement | Why it matters |
|---|---|---|
| **Mobile-first** | Works well on a 5–6" low-end Android phone; big tap targets | The phone *is* the computer at the front desk |
| **Offline-first** | Every entry works with no internet and syncs when the connection returns | Clinic internet is unreliable; the queue can't stop |
| **Speed** | Registration of a returning patient in under 10 s, a new patient in under 30 s | Must beat the notebook |
| **Multi-device sync** | Reception phone + doctor phone see the same queue | Common setup |
| **Money integrity** | Money entries are never hard-deleted; they are cancelled or reversed with a reason, and there is an **audit log** | Prevents fraud and disputes; staff handle cash |
| **Day lock** | After "Day Close", only the owner can edit that day | Keeps reports trustworthy |
| **Backup** | Cloud backup + manual export | Losing a phone must not mean losing data |
| **Privacy and security** | Login PIN, role-based access, encrypted transport, data separated per clinic | Health data is sensitive (India: **DPDP Act 2023**) |
| **Low cost** | Runs on free or cheap hosting tiers at first | Small clinics are price-sensitive |
| **Simple language** | Plain words, local language later | Staff may not be comfortable with English or technical terms |

---

## 5. Data model (first draft)

```
Clinic        (id, name, address, phone, logo, settings, created_at)
User          (id, clinic_id, name, phone, role[owner|staff|doctor], pin_hash, active)
Patient       (id, clinic_id, code, name, phone, gender, dob/age, address, notes, created_at)
Service       (id, clinic_id, name, default_price, active)          -- fee master
Visit         (id, clinic_id, patient_id, date, token_no, complaint, status, doctor_id, created_by)
Bill          (id, clinic_id, visit_id?, patient_id, subtotal, discount, total, paid, due, status[active|cancelled])
BillItem      (id, bill_id, service_id, name, qty, price, amount)
Payment       (id, clinic_id, bill_id?, patient_id, amount, mode[cash|upi|card|other], type[payment|refund], date, created_by)
Expense       (id, clinic_id, category, amount, mode, note, date, created_by)
DayClose      (id, clinic_id, date, totals_snapshot, closed_by, closed_at)
AuditLog      (id, clinic_id, user_id, entity, entity_id, action, before, after, at)
```

Key rules:
- `due = total − sum(payments on bill)`. Dues are always **calculated** from bills and payments, never typed in by hand.
- Token number = next number for (clinic, date).
- Patient matching uses **phone number**, but one phone can belong to several family members, so after searching, pick the patient from a list.

---

## 6. Technology options

| Option | Pros | Cons |
|---|---|---|
| **A. PWA (installable web app)**: React + Vite, offline storage | One codebase for Android, iPhone and desktop; installs from a link (no Play Store needed); cheapest and fastest to build; easy updates | Bluetooth printing and background notifications are limited on iOS |
| **B. Flutter** | Real native app, strong offline support, good printer support | Needs Play Store publishing, a separate build pipeline, slower iteration |
| **C. React Native (Expo)** | Native, JavaScript skills | Same store overhead as B |

**Backend choices**
- **Firebase (Firestore + Auth)**: offline caching and sync are built in (the hardest part is solved), generous free tier, phone OTP login.
- **Supabase (Postgres + Auth)**: real SQL, easier reports, but offline sync has to be built ourselves.

**Recommendation:** **PWA (React + TypeScript + Vite + Tailwind) + Firebase Firestore with offline persistence**, hosted on Firebase Hosting.
- Fastest way to get a usable product into a real clinic.
- Offline and multi-device sync work out of the box.
- Can be wrapped as a Play Store app later (Capacitor/TWA) if needed, with no rewrite.

---

## 7. Risks and how we handle them

| Risk | Mitigation |
|---|---|
| Staff keep using the notebook | Speed-focused UI, very few required fields, test with a real clinic early |
| No internet | Offline-first design; sync status shown on screen |
| Phone lost or broken | Cloud sync + export; PIN lock |
| Cash discrepancies or misuse | Audit log, no hard deletes, day close, owner-only edits |
| Old notebook data | Start fresh from a go-live date; optional bulk import of patients from Excel |
| Family members sharing one phone | Phone search shows a list; patient code is the unique ID |
| Data privacy law | Minimal data collected, consent note, per-clinic isolation, data export/delete on request |

---

## 8. Details needed from you (open questions)

**Business context**
1. **Country / currency**: India (₹, UPI)? This affects payment modes, GST and the DPDP law.
2. **Is this for one clinic you know (your own or a friend's), or a product to sell to many clinics?** This decides whether multi-clinic (SaaS) support is needed from day 1.
3. Typical clinic size: patients per day, number of doctors, number of staff?
4. Specialty: general practice, dental, pediatric, physiotherapy? The fields and services differ.

**Workflow**
5. Exactly which columns do they write in the current notebooks? (A photo of one page of each notebook would help a lot.)
6. Do they **dispense medicines** at the clinic and charge for them? If yes, inventory moves up in priority.
7. Do patients get a **printed receipt**, and do they have or want a printer?
8. Walk-in tokens only, or appointments too?
9. How often do patients pay later (dues)?

**Users and devices**
10. Who will use it: only reception, or the doctor too? On how many phones?
11. Which language(s) does the staff prefer?
12. Login preference: phone OTP, email + password, or a simple PIN?

**Product and budget**
13. Should money be collected **through** the app (UPI payment links), or only **recorded**? (Recording is much simpler; collecting needs a payment gateway and KYC.)
14. Any hosting budget, or stay on free tiers to start?
15. Will it eventually be on the Play Store, or is "install from a link" (PWA) fine?

---

## 9. Decisions (answers received)

| # | Question | Answer | What it means for the build |
|---|---|---|---|
| 1 | Country | **India** | ₹ currency, UPI/Cash/Card modes, DPDP Act 2023, GST-ready later, Indian phone (+91) validation |
| 2 | Single clinic or product | **Product sold to many small clinics** | **Multi-tenant SaaS from day 1**: each clinic's data fully isolated; self sign-up and onboarding; super-admin panel; subscription and trial handling |
| 3 | Size | **One room + pharmacy, 30–50 patients morning + 30–50 evening** | **Morning/Evening sessions** (OP shifts); up to ~100 visits/day; tokens restart each session; the queue must stay fast on a single phone |
| 3 | Specialty | **Varies: General, Pediatric, Ortho, Gynec, Dental, …** | Specialty chosen at onboarding; it loads **default services and fees**; optional specialty fields come later (child weight, LMP/EDD, tooth number) |
| 4 | Notebook columns | **S.No, Name, Phone, Address, Amount** | Registration form = exactly these 4 fields + amount. Age/gender optional. Matches what staff already do, so it's easy to adopt |
| 5 | Pharmacy | **Yes, recorded separately today** | Two income heads: **OP/Consultation** and **Pharmacy**. MVP: quick pharmacy sale entry (amount + optional items). Phase 2: medicine stock and expiry |
| 6 | Payments | **Record first; collect by UPI/QR later** | MVP records mode only. Phase 2: show the clinic's **UPI QR** (built from its UPI ID, no gateway, staff confirms manually). Phase 3: payment gateway (Razorpay/Cashfree) with automatic confirmation |

### SaaS-specific additions (because it is sold to many clinics)
- **Clinic onboarding:** sign up with phone OTP → clinic name, address, specialty, doctor name, UPI ID (optional) → ready in under 2 minutes.
- **Tenant isolation:** every record carries `clinic_id`; database security rules allow access only to members of that clinic.
- **Super-admin panel (for you):** list of clinics, plan/trial status, activate/suspend, usage counts.
- **Subscription:** 14–30 day free trial → monthly/yearly plan (for example ₹299–₹599/month; to be decided). Start with manual payment and activation; automate later.
- **Branding per clinic:** name/logo on receipts and reports.

---

## 10. Locked MVP scope (v1)

1. Clinic sign-up (phone OTP), clinic profile, specialty, staff accounts (Owner / Staff)
2. **Session-wise OP register**: Morning/Evening tokens; fields: Name, Phone, Address, Amount (+ optional age/gender/complaint); returning patient found by phone search
3. Queue status: Waiting → Done (with Doctor optional)
4. **OP billing**: services from the specialty template, discount, payment mode (Cash/UPI/Card), part payment → dues
5. **Pharmacy sales**: quick entry (patient optional, amount, mode, optional item names)
6. **Dues**: list, collect later
7. **Expenses**
8. **Reports**: session close / day close (OP vs Pharmacy, Cash vs UPI, expenses, net), date range, export Excel/PDF, WhatsApp share
9. Offline-first + sync, audit log, no hard deletes of money entries
10. Super-admin: clinic list, trial/active/suspended

**Phase 2:** UPI QR display, receipt printing/PDF, prescriptions, pharmacy stock & expiry, WhatsApp reminders, Tamil/Hindi/other languages, specialty fields, subscription automation.
**Phase 3:** payment gateway auto-confirmation, appointments/online booking, multi-doctor, GST invoices, Tally export, ABHA.

---

## 11. Proposed step-by-step build plan

| Step | Deliverable |
|---|---|
| **0** | ✅ Key questions answered; MVP scope locked (section 10) |
| **1** | ✅ Project setup: React + TS + Vite + Tailwind PWA, Firebase project, folder structure, CI |
| **2** | ✅ Auth and multi-clinic setup: phone OTP, clinic onboarding + specialty template, staff, roles, tenant security rules |
| **3** | ✅ Patients: register, search, edit, patient profile |
| **4** | ✅ Session-wise OP register (Morning/Evening tokens), queue status |
| **5** | ✅ Fee master + billing + payments (cash/UPI/card, partial) |
| **6** | ✅ Pharmacy sales entry + Dues |
| **7** | ✅ Expenses |
| **8** | ✅ Reports: day close, date range, export Excel/PDF, WhatsApp share |
| **9** | ✅ Offline testing, audit log, super-admin panel, backups |
| **10** | 🟡 Pilot in a real clinic → fix feedback → v1.0 — pilot kit ready (deploy, update prompt, feedback, problem reports, [playbook](PILOT.md)); waiting on the clinic |
| **11+** | Phase 2 features (prescriptions, receipts, reminders, inventory) |
