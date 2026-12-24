# Staff, attendance and payroll · Lab · Keyboard shortcuts — analysis and plan

Written 24 Dec 2026. Each feature below covers what a small Indian clinic actually does
today, the rules that apply, the options considered, what was chosen, and the steps to
build it.

---

## 1. Staff management, attendance and payroll

### How it works in a small clinic today
- 2–10 people: receptionist, nurse(s), pharmacist, lab technician, cleaner / helper, sometimes
  a salaried junior doctor. **Most of them never log in to the app.** Only the desk and the
  doctor have logins today.
- Attendance is a notebook at the desk: a tick or "A" against each name every day.
- Salary is a fixed monthly amount, or a daily wage for helpers. It's paid in cash or UPI in the
  first week of the month. Days absent beyond the allowed leave are cut. Advances
  are given mid-month and recovered from the salary.
- Salary is one of the clinic's biggest costs. Today it goes in Expenses by hand with no link
  to attendance.

### Rules that apply (checked December 2026)
- The four labour codes have been **in force since 21 Nov 2025**. The Code on Wages (Central) Rules,
  2026 were notified on 8 May 2026.
- **Monthly wages are due by the 7th of the next month**, for every employer, with no salary ceiling. Daily
  wages are due at the end of the shift. **Final dues within 2 working days** of someone leaving.
- **A wage slip, on paper or electronic, must be given on or before the day wages are paid** (Rule 34,
  Form V).
- **PF** applies from 20 employees and **ESI** from 10, so most small clinics are outside both.
  The app records the **deduction amount** but doesn't calculate PF or ESI.
- **Professional tax in Tamil Nadu** is half-yearly, at most ₹1,250 per half-year. Each local body sets its own
  slabs, and published figures disagree. So the app has **no hard-coded slabs**: the owner types the PT amount in the
  months they deduct it (usually August and January).
- State rules under the codes are still being made. Nothing here depends on a state-specific
  form.

Sources: [Code on Wages (Central) Rules 2026](https://www.praansconsultech.com/labour-codes/central/code-on-wages-central-rules-2026),
[wage slip and the 7th rule](https://khannaandassociates.com/blog/mandatory-wage-slip-2026/),
[salary due dates 2026](https://hazri.anikt.com/guides/salary-payment-due-date/),
[TN professional tax (Frappe)](https://docs.frappe.io/hr/india-payroll/professional-tax),
[TN professional tax (Cleartax)](https://cleartax.in/s/professional-tax-tamil-nadu).

### Options considered

| Question | Options | Chosen, and why |
|---|---|---|
| Who is "staff"? | Only app logins / a separate staff register | **A separate staff register.** Most staff have no login. A register entry can be linked to a login. |
| Who marks attendance? | Each person checks in on their phone / the desk marks a daily register / both | **The daily register, as the main method**, because it is how clinics work now and covers staff without phones. Everyone starts as Present, so only exceptions need a tap. **Staff with a login can also tap "I'm here"**, which records the time. |
| Check-in location (GPS) or selfie | Yes / no | **No.** It adds privacy duties under the DPDP Act and staff pushback, and the clinic is one room anyway. |
| Day types | Present, Absent, Half day, Paid leave, Weekly off, Holiday | All six. Late arrival is shown from the check-in time. |
| Salary maths | Calendar days / 26 working days / 30 days | **Calendar days**, the most common in small establishments. Per-day rate = monthly salary ÷ days in the month. Weekly offs and holidays are paid. Absences beyond the free leave are cut. Half day = ½. |
| Daily wage | Separate type | Yes: pay = wage × (days present + ½ × half days + paid leave + paid holidays). |
| Advances | Ignore / record and recover | **Record and recover.** An advance is booked as a salary expense on the day it's given. The payslip deducts it, and pay day books the rest. The month's expense then equals gross pay, with no double counting. |
| Paying salary | Just a slip / slip plus expense | **"Mark paid" creates the salary expense in the same save.** Reports and profit then include salaries without a second entry. |
| Privacy | Everyone sees salaries / owner only | **Salary, pay terms, advances and payslips are visible to the owner only.** A staff member with a linked login sees **their own** payslips. Names and attendance are visible to the desk, so they can mark the register. |
| Changing the past | Free / lock | **Staff can mark today and yesterday. The owner can mark any day of a month that's still open.** The payslip keeps the figures it was paid on, so a later attendance change never alters a paid payslip; to pay again, cancel the payslip (with a reason). |

### What gets built
1. **More → Staff register**: name, job (Receptionist, Nurse, Pharmacist, Lab technician, Helper /
   cleaner, Doctor, Accountant, Other), phone, joining date, weekly off day, link to an app login,
   left on (date).
   - The owner adds the pay terms: monthly salary or daily wage, free leave days per month and payment mode.
2. **Attendance**: a day screen with everyone listed as Present by default. Tap to change the day type; times are optional.
   - A month grid per person with totals.
   - "I'm here" button for staff who log in.
   - The owner decides whether the desk can mark attendance (on by default).
3. **Payroll** (owner): pick a month, and every active person gets a worked-out payslip:
   - Payable days, gross pay, deduction for unpaid absences, advance recovered, PT or other deductions,
     bonus or incentive, and net pay.
   - The owner can adjust a figure, and must give a reason.
   - **Mark paid** (cash / UPI / bank) creates the salary expense and saves the payslip with the figures it was paid on.
   - **Print / WhatsApp payslip** (Form V contents: employer, name, job, month, days, gross, each
     deduction, net, date paid).
4. **Advances**: give an advance and see what's outstanding. It's recovered on the next payslip, fully or
   in part.
5. **Reminders on Today (owner)**: "Salaries for November are due by 7 December" until all are paid.
   "Arun left on 3 Dec: final pay due by 5 Dec".
6. **Security rules**: `staff` (members read, owner writes), `staffPay`, `advances`, `payslips`
   (owner only, plus a person's own payslips), `attendance/{date}` (owner, or the desk when allowed;
   desk only for today and yesterday; a paid payslip keeps its own figures). Paying writes the payslip and the expense in one batch,
   and the rules check that they match.

**Plan:** Pro.

---

## 2. Lab (Pro)

### How it works in a small clinic lab today
- The doctor writes tests on the prescription. The patient pays at the lab counter and the sample is
  collected. The technician runs the tests and writes or prints a report. The patient comes back, or the
  report is sent on WhatsApp. Tests the clinic can't do go to an outside lab.
- The commonest tests are CBC, blood sugar (fasting, after food, random), HbA1c, lipid profile, liver and
  kidney tests, thyroid, urine routine, Widal, dengue NS1 / IgM, malaria, CRP, ESR,
  blood group, pregnancy, HBsAg / HIV / HCV, electrolytes, uric acid, vitamin D and B12.

### What a report must carry
ISO 15189 (the standard NABL uses) expects:
- The test name, the lab's name, a unique patient identity, age and sex where needed, and who the report is for.
- The result with its unit and reference range.
- Sample collected and reported times, and who reported or verified it.

In India the clinic is responsible for having reports **verified by a qualified, registered
person**. The app records **who entered** and **who verified** each report, and prints a signature
line. Under the HIV and AIDS (Prevention and Control) Act, 2017, **HIV tests need informed consent and the
result must stay confidential**. Such tests ask for consent, and their results are shown only to the owner and doctors.
Source: [WHO LQMS, records and report contents (ISO 15189)](https://extranet.who.int/lqsi/sites/default/files/attachedfiles/LQMS%2016-6%20Overview%20records.pdf).
The app doesn't claim NABL compliance.

### What the Lab menu needs
| Need | Design |
|---|---|
| **Test list with prices** | About 60 common tests built in, each with parameters, units, sample type and reference ranges by sex and adult/child. A CBC carries Hb, WBC (TLC), DLC, platelets and the other counts. Results are numbers, choices (Positive/Negative, Reactive/Non-reactive) or text. The owner sets prices, hides tests and adds their own. |
| **Ordering** | From the **Doctor screen** ("Order lab tests") or at the lab desk for walk-ins with an outside prescription. Ordering creates a **lab bill**, kept separate from OP and pharmacy money in reports, paid now or later (dues work as today). |
| **Lab queue** | Groups: To collect → Collected (sample time, by whom) → Results ready → Verified → Given. **Outside lab**: send, then enter results when they come back. |
| **Entering results** | One box per parameter with the unit and range shown. H/L flag set automatically, critical values highlighted, the last result shown for comparison, and a comment box. |
| **Verifying** | The doctor or owner verifies; the report can't be printed as "final" before that. Changes after verifying need a reason and are logged. |
| **Report** | Printed on A4 / A5 with the clinic header, patient (P-no, age/sex), referring doctor, sample and report times, results with units, ranges and flags, entered and verified by, and "End of report". A WhatsApp summary goes to the patient's number. |
| **Doctor and history** | The Doctor screen shows "Lab: 2 of 3 ready". The patient page and the prescription page show lab results with dates. |
| **Money** | The lab bill is a third bill type (OP, Pharmacy, **Lab**). The day close and reports show lab income. Reagent purchases already have the expense type "Lab / outside tests". |
| **Menu** | **Lab** appears in the main menu once the owner turns the lab on (Pro). A 360 px phone fits six bottom-menu items, so with the lab on, the bar becomes Today · Doctor · Patients · Pharmacy · Lab · More, and Reports moves into More. Desktop shows everything. |
| **Rules** | `labTests` (owner writes, members read); `labOrders` (members create while on Pro, status moves forward only, results editable before verifying, logged after); lab bills checked like the others; confidential results limited to owner and doctors. |

### Steps
1. Test list, reference ranges and flags (domain logic and unit tests).
2. Turn on the lab, and manage test prices and own tests (settings).
3. Order tests (Doctor screen and lab desk) and create the lab bill.
4. Lab queue: collect the sample, enter results, verify. Plus outside lab.
5. Report print and WhatsApp; results on the Doctor screen, patient page and prescription.
6. Lab income in reports. Rules and browser tests throughout.

---

## 3. Keyboard navigation and shortcuts

Desktop reception staff type fast and don't want to use the mouse. The rules followed:
- **WCAG 2.1.4**: single-letter shortcuts must be possible to **turn off**, so there's a switch in More.
- Shortcuts **never fire while typing** in a box.
- Each button shows its key (`aria-keyshortcuts` and a hint).

| Where | Keys |
|---|---|
| Anywhere | `?` show all shortcuts · `/` jump to the page's search box · `n` new patient · `g` then `t` Today, `d` Doctor, `p` Patients, `h` Pharmacy, `l` Lab, `r` Reports, `e` Expenses, `u` Dues, `s` Staff, `m` More · `Esc` close a dialog or editor |
| Lists (Today, Doctor, pharmacy queue, lab queue) | `j` / `k` or `↓` / `↑` move between patients · `Enter` open · on Today `c` call in, `d` done, `b` bill · on Doctor `c` call in, `w` write prescription, `d` consultation done · pharmacy queue `m` give medicines (`g` is kept for go-to) · `Enter` opens a row · Doctor `l` order lab tests |
| Forms | `Ctrl`+`Enter` (`⌘`+`Enter` on Mac) save · after a failed save, focus jumps to the first wrong field |
| Always | "Skip to main content" link; visible focus ring; dialogs keep focus inside and return it when closed; after changing page, focus moves to the page heading |

On phones and tablets without a keyboard none of this shows up.

---

## Order of work
1. Staff register and attendance → 2. payroll, advances and payslips → 3. lab, steps 1–6 → 4. keyboard
(last, so it covers the new Staff and Lab screens too). Each step gets unit, rules and browser tests and
screenshots, and is shown before pushing.

## Decisions (agreed 24 Dec 2026)
- Staff register, attendance, payroll, advances and payslips: **Pro**.
- With the lab on, the phone menu is Today · Doctor · Patients · Pharmacy · Lab · More, and **Reports moves into More**.

## What was built (24 Dec 2026)
- **Staff and payroll (Pro):** staff register (with or without an app login), daily attendance (desk: today and
  yesterday, if the owner allows; owner: any day), "I'm here" check-in, month calendar, pay terms (monthly with free
  leave days, or daily wage), advances, payroll worked out from attendance, "Mark paid" books the salary expense
  with the payslip, payslip print and WhatsApp, staff see their own payslips, cancel with reason, reminder on Today
  for salaries due by the 7th and final pay for leavers.
- **Lab (Pro):** about 45 common tests with typical adult ranges, editable prices and own ranges, own tests; lab
  orders from the Doctor screen, a patient page or the lab desk; lab bill (LB-0001) with the same number as the order;
  steps To collect → Results to enter → To verify → Report ready → Given; outside lab; automatic H / L / abnormal and
  critical warnings; verification by the owner or a doctor's login; corrections need a reason and are verified
  again; report print and WhatsApp; HIV needs recorded consent and only the owner and doctors see its result;
  cancelling the lab bill cancels the order; lab money in Reports and the Excel download.
  Child-specific ranges are not built in: the clinic can set its own ranges.
- **Keyboard:** as in the table above, plus "Skip to main content", focus to the page heading after changing screens,
  focus to the first wrong box after a failed save, and an off switch in More (remembered per computer).
