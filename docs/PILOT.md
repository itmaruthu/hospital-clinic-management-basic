# Pilot playbook: from first clinic to v1.0

The app is feature-complete for the MVP (steps 1–9). The pilot proves it in one real clinic
for 4 weeks before selling it widely. This page is the checklist for you, the seller.

Current version: **0.9.0** (pilot). It becomes **1.0.0** when the "Ready for v1.0" list at
the end is all ticked.

---

## 1. Go-live checklist (once, about 2 hours)

### Firebase project
- [ ] Create a Firebase project, e.g. `clinicdesk-prod`, location **asia-south1 (Mumbai)** for Firestore (data stays in India and is fastest there). The location cannot be changed later.
- [ ] Switch to the **Blaze (pay-as-you-go)** plan — phone sign-in by SMS needs it.
- [ ] Google Cloud console → Billing → **Budgets & alerts**: add a monthly budget (e.g. ₹1,000) with email alerts at 50 % and 90 %.
- [ ] Authentication → Sign-in method → enable **Phone**.
- [ ] Authentication → Settings → **SMS region policy**: allow only **India**. This blocks SMS fraud to other countries.
- [ ] Authentication → Settings → **Authorized domains**: add the domain you will use (the `*.web.app` one is already there).
- [ ] Add a **test phone number with a fixed OTP** (Authentication → Sign-in method → Phone) for your own demos, so demos don't use real SMS.
- [ ] Firestore → create the database in **production mode** (our rules are deployed next).
- [ ] Turn on daily backups and 7-day point-in-time recovery (see README → Backup). Use your project ID:

```bash
gcloud config set project YOUR_PROJECT_ID
```

```bash
gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=14w
```

```bash
gcloud firestore databases update --database='(default)' --enable-pitr
```

### Publish the app
- [ ] Project settings → Your apps → add a **Web app**; copy its config values.
- [ ] GitHub → Settings → Secrets and variables → Actions: add the variables and secret listed at the top of `.github/workflows/deploy.yml` (Firebase config values, project ID, your support WhatsApp number, and a service-account key with the *Firebase Admin* role).
- [ ] GitHub → Actions → **Deploy** → Run workflow → *everything*. It runs all the tests first, then publishes the app, security rules and indexes.
- [ ] Optional: Hosting → **Add custom domain** (e.g. `app.yourbrand.in`).

### Make yourself admin
- [ ] Open the app on your phone, sign in once (you will see "Set up your clinic" — don't create one).
- [ ] Run, then open `/admin` and tap **Check again**:

```bash
npm run set-admin -- --project YOUR_PROJECT_ID 9812345678
```

### Dry run (30 minutes, your own phones)
- [ ] Create a test clinic, invite a second phone as staff, register 5 patients, give tokens in both sessions, bill (cash, UPI, part, pay later), a pharmacy sale, an expense, cancel one payment.
- [ ] Reports → Today: totals match what you entered by hand.
- [ ] Turn on airplane mode, add 2 patients and a bill, close the app, reopen, turn airplane mode off: the header goes *Syncing… → Online* and the second phone sees the entries.
- [ ] Admin panel: your test clinic shows tokens today; send yourself feedback from Help & feedback and see it in the **Feedback** tab.
- [ ] In the admin panel, **Suspend** your test clinic so it doesn't count.

---

## 2. Choosing the pilot clinic

Pick a clinic that is:
- **typical**: one doctor, one or two staff, 30–100 patients a day, with a pharmacy counter;
- **friendly**: the doctor wants it to work and will tell you honestly what's wrong;
- **reachable**: you can visit on day 1, day 3 and the end of week 1;
- using an **Android phone or a PC** at the reception desk, with mobile data or Wi-Fi most of the day.

Offer the pilot free for 3 months, in return for 4 weeks of feedback.

---

## 3. Day 1 setup visit (about 90 minutes, before the morning OP)

1. **Install** on the reception phone (Chrome → ⋮ → *Install app* / *Add to Home screen*) and on the doctor's phone. On a desk PC use Chrome → *Install*.
2. The **doctor signs up** with their own mobile number: clinic name, doctor, specialty, and when the evening session starts (e.g. 2 PM).
3. **Fee list**: More → Services & fees. Set the real consultation fee and the common procedures.
4. **Staff**: More → App logins → invite each staff member by mobile number; they sign in on their phone and tap *Join*.
5. Decide who records expenses (More → App logins → *Staff can record expenses*).
6. Give each staff member the printed **[staff guide](STAFF-GUIDE.md)**, and walk through 3 practice patients together. Cancel the practice bills afterwards with the reason "Practice".
7. Stick the **daily check sheet** ([pilot-daily-check.csv](pilot-daily-check.csv), print it) next to the notebook.
8. Tell them: *if anything is confusing, tap More → Help & feedback and write it — or WhatsApp me.*

---

## 4. The 4 weeks

| Week | How they work | Your job |
|---|---|---|
| **1** | **App and notebook both.** Every patient goes in both. At day end, fill the daily check sheet: notebook vs app patients, cash, UPI. | Visit day 1 and day 3. Check the admin panel every evening. Fix anything blocking within 24 hours. |
| **2** | **App first**, notebook only as a backup line (name + amount). | Call the doctor mid-week. Fix the top 3 annoyances. |
| **3** | **App only.** Notebook put away. | Watch tokens-per-day for drops (a drop = they went back to paper; ask why). |
| **4** | **App only.** Owner uses Reports, Dues and day-close WhatsApp share. | End-of-pilot interview (section 6). Ask about price. |

### Check every evening (5 minutes)
- **Admin → Clinics**: *tokens today* for the pilot clinic. Compare with their usual patient count.
- **Admin → Feedback**: new messages. Reply on WhatsApp the same day, even if only "noted".
- **Admin → Problems**: any crash or error. Each one is a bug to fix; the version and screen are attached.
- Ask the doctor to glance at **More → Activity log**: many cancellations can mean the screens are confusing (or someone is misusing them).

### When something goes wrong
| Severity | Example | Fix within |
|---|---|---|
| **Blocker** | can't sign in, can't save bills, totals wrong, data missing | same day |
| **Major** | a common task takes too many taps; offline sync stuck | 3 days |
| **Minor** | wording, layout, nice-to-have | collect for the next release |

Publish fixes with **Actions → Deploy**. Open apps show **"A new version of the app is ready — Update"**; nothing is lost if they tap *Later*. The version is shown at the bottom of More and on Help & feedback, so you can confirm they updated.

---

## 5. What to measure

| Measure | Target | Where |
|---|---|---|
| Patients entered in the app vs notebook | ≥ 95 % from week 2 | daily check sheet |
| Day-close cash and UPI vs counted cash / UPI statement | match to the rupee on 5 days in a row | daily check sheet |
| Time to register a new patient and give a token | ≤ 30 seconds | watch on a visit, with a stopwatch |
| Time for a returning patient (search → token) | ≤ 10 seconds | watch on a visit |
| Crashes / errors | 0 unfixed | Admin → Problems |
| Lost entries after offline use | 0 | daily check sheet + staff |
| Staff need help | not after week 1 | ask |
| Owner opens Reports | ≥ 3 days a week by week 4 | ask |

---

## 6. End-of-pilot interview (doctor and each staff member, 20 minutes)

1. What do you do **faster** now than with the notebook? What is **slower**?
2. Which screen do you use most? Which one confused you?
3. Was there a day the internet was bad? Did anything go missing?
4. Did the day-close numbers ever not match the cash? What happened?
5. What did you still write on paper, and why?
6. What is the one thing you'd add? (Common answers to probe: printed/WhatsApp receipt, UPI QR on the bill, prescriptions, follow-up reminders, medicine stock.)
7. Would you recommend it to another doctor? Who?
8. **Price**: "If this were ₹___ a month, would you pay?" Try ₹299, ₹499 and ₹799 with different clinics; or ₹2,999 / ₹4,999 a year.

Write the answers into a copy of this file, one per clinic.

---

## 7. Ready for v1.0

- [ ] 4 pilot weeks done with the notebook put away from week 3
- [ ] Day-close totals matched the cash on 5 consecutive days
- [ ] No open blocker or major issue; Admin → Problems empty for 7 days
- [ ] Staff used it without help in weeks 3–4
- [ ] The doctor would recommend it, and agreed a price
- [ ] Backups switched on and **one restore practised** into a spare database
- [ ] Privacy policy and terms published on your website (patient data falls under India’s DPDP Act; typically the clinic is the *data fiduciary* and you are its *data processor* — have a lawyer check the wording), linked from your sales page
- [ ] Final branding (name, icon, colours) decided

Then: set `"version": "1.0.0"` in `package.json`, deploy, and tag the release.

## Phase 2 candidates (from the analysis; let the pilot decide the order)
Patient receipts on WhatsApp / print · UPI QR for each bill · prescriptions · follow-up reminders · pharmacy stock · regional languages (Tamil, Hindi, Telugu, Kannada…) · importing old patient lists.
