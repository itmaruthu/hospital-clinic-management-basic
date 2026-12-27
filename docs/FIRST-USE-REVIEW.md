# First-use review: MedFlow through a tester's eyes

Date: 27 Dec 2026. Tested as a new clinic owner who has never seen the app: public page, sign-up, clinic set-up,
a morning OP (two patients, tokens, doctor, bill, pharmacy sale), dues, expenses, day close, plans and help.
Run on a phone screen (Pixel 7 size) against the local test servers. Every finding below was seen in the app
or confirmed in the code; nothing is guessed.

## What already works well

- Sign-up is three fields; services and fees load for the specialty, so a bill can be made in the first minute.
- Words are the clinic's own (token, OP, bill, due). Errors appear under the field that is wrong.
- Money is never deleted; cancelling needs a reason and is logged. Offline work is reliable.
- Day close is clear and shareable on WhatsApp. Duplicate warnings, keyboard use and screen-reader support exist.

## Findings, most important first

| # | Area | What I saw | Why it matters to the business | How to make it right |
|---|---|---|---|---|
| 1 | Billing | **No receipt.** A saved OP bill or pharmacy sale has no Print or WhatsApp receipt. Clinic settings even say the phone number is "printed on receipts". | Patients ask for a receipt for office or insurance claims. Without one the desk keeps a paper book, so the app is not their only record. | "Receipt" on every bill and sale, and offered right after saving: Print (small thermal printer and A5) and WhatsApp, with clinic name, address, phone, doctor and registration no., bill no., items, paid, due and mode. |
| 2 | Patients | **The same person can be registered twice.** Same mobile, same name, same age saved as P-0001 and P-0002, with two tokens. The yellow note says the number exists but gives no button to use that patient. | History splits: prescriptions, dues and lab reports end up on two records. The doctor misses past visits; dues are missed. | When the typed name matches a patient on that number, stop and ask "Is this Lakshmi Devi (P-0001)?" with **Yes, give token** and **No, a different person**. Add a **Give token** button inside the yellow note. Owner can merge two records. |
| 3 | Money | **A patient can be seen without a bill, unnoticed.** Token 2 was marked done with no bill; Today and the day close show nothing. | Lost fees are an owner's biggest worry when staff run the desk. | "Not billed" mark on done patients. Day close line: "Seen without a bill: 1", with **Bill now** or **No charge** (reason: free review, staff family, charity). |
| 4 | Money | **No cash per person.** Day close totals cash for the clinic, not who collected it. | With two desk staff or shift changes, the owner cannot check the cash handed over. | "Collected by" in the day close: each login's cash and UPI. |
| 5 | Public page | **Out of date.** It lists prescriptions and medicine stock as "not done yet" (both exist), says nothing of the doctor screen, lab, staff and payroll, review reminders or self-token, shows the old menu, and hides prices that are now fixed. | This is the first screen a buyer sees; it undersells the product and makes it look unfinished. | Rewrite: what each plan gives, the three prices, the doctor and lab screens, a current picture. |
| 6 | First run | **No guide after sign-up.** The owner lands on an empty Today screen; UPI ID, fees, doctor's registration no., staff logins and evening time sit inside More. | Owners who don't set UPI or invite staff in week one rarely convert after the trial. | A "Get your clinic ready" card on Today for the owner: UPI ID, check fees, doctor details, invite staff, try a token. Ticks itself off; can be hidden. |
| 7 | OP rules | **No free review period.** Many clinics let one consultation cover a review visit within some days. The desk must remember and pick "Review Visit" by hand. | Wrong charges upset patients; forgotten charges lose money. | Setting: "Consultation covers review visits for N days". When giving the token show "Free review till 2 Jan" and bill ₹0 as a review. |
| 8 | Lab | **Outside-lab cost is not recorded.** Sending a test outside records only the lab's name. | The clinic pays the outside lab, so lab income and profit are overstated. | "Outside lab charge" on the order, booked as an expense when paid. |
| 9 | Set-up | Sign-up offers 8 specialties; Add doctor offers the full list. | Small, but looks inconsistent on day one. | Use the same list in both. |
| 10 | Pharmacy | A sale with no amount yet shows "Save sale (unpaid)", even for a walk-in who must pay in full. | Confusing first sight of the screen. | Show "Enter the amount" until there is an amount. |
| 11 | Privacy | No note at registration about how patient data is kept. | India's data protection law (DPDP Act 2023) expects notice and a way to ask for deletion. Needs a legal check. | One line on the new-patient form and a privacy page; owner can delete a patient on request. |
| 12 | Pharmacy (decision) | Sales are by amount; the bill carries no batch, expiry or prescriber. | Pharmacies selling prescription medicines are expected to keep these on the sale bill. Needs a product and legal decision. | On Plus/Pro with stock on, print batch and expiry on the receipt and ask the prescriber for marked medicines. |

## Fixed (27 Dec 2026)

- **1 Receipts:** every OP bill, pharmacy sale and lab bill has **Print receipt** (fits a small receipt printer or A4) and **Send on WhatsApp** (to the patient's number; walk-ins choose the chat). The "saved" message links straight to it.
- **2 Duplicate patients:** the yellow box has **Give token** / **Open** for each patient on the number. Registering the same name on the same number (case, dots and word order ignored) stops and asks "Is this the same person?". If the patient already has a token, "Yes" opens the queue instead of giving a second one. A quick tap on Register waits for the lookup, so it cannot slip through.
- **3 Seen without a bill:** done patients with no bill show under **Seen, not billed** on Today, and in a **Seen without a bill** list (with a Bill button) in the day close and its WhatsApp text. **No charge** marks a visit free with a reason (quick choices: free review, staff or family, charity, doctor said no charge); who marked it is saved and the security rules check the name. Free visits are listed in the day close.
- **5 Public page:** rewritten. A day at the clinic (reception, doctor, pharmacy, lab, fees, day close) with the plan each part needs; the three plans with monthly and yearly prices, read from the same plan list the app uses; a receipt question; an up-to-date "not done yet" list (appointments, IP, GST, insurance, automatic messages); a current picture with today's menu. The `VITE_PRICE_NOTE` setting is gone.
- **6 First run:** a **Get your clinic ready** card on Today for the owner: add UPI ID, check fees, doctor's registration number, invite desk staff, give the first token. Each step links to the right screen, ticks itself off from what the clinic has done, and the card goes away when all five are done. **Hide** puts it away on that device.

## Suggested order

1. Receipts (1), duplicate patients (2), unbilled patients (3). These are what a clinic notices in the first week.
2. Public page (5) and the first-run card (6). These decide whether a trial becomes a sale.
3. Cash per person (4), free review period (7), outside-lab cost (8).
4. Small fixes (9, 10), then the privacy and pharmacy decisions (11, 12).
