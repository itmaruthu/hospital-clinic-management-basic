# Plans and pricing

ClinicDesk has a 30-day free trial with every feature. After it, a clinic picks one
of three plans. Payment is by UPI, arranged on WhatsApp; the admin turns the plan on
(`/admin` → Plan → Mark paid). Nothing is charged automatically.

| | Basic | Plus | Pro |
|---|---|---|---|
| Monthly | ₹499 | ₹799 | ₹999 |
| Yearly (2 months free) | ₹4,990 | ₹7,990 | ₹9,990 |
| Patient register, OP tokens, bills, dues, UPI QR, pharmacy sales, expenses, offline | ✓ | ✓ | ✓ |
| Today's day close, shared on WhatsApp | ✓ | ✓ | ✓ |
| Staff logins besides the owner | 1 | Up to 3 | Any number |
| Medicine stock: counts, low-stock alerts, history | — | ✓ | ✓ |
| Prescriptions: print, WhatsApp, repeat last, turn into a pharmacy sale | — | ✓ | ✓ |
| Medicine batch, expiry, supplier and price paid; expiring list; profit per medicine | — | ✓ | ✓ |
| Review-visit reminders on Today, one-tap WhatsApp | — | ✓ | ✓ |
| Reports for any period; profit and loss with the period before; bills register and P&L for the accountant (Excel) | — | — | ✓ |
| Full backup download any time | — | — | ✓ |
| More than one doctor: own queue and token numbers, split in reports | — | — | ✓ |
| Patient self-token: waiting-room QR, token on the patient's phone | — | — | ✓ |
| Lab: tests and prices, results with High/Low flags, doctor verification, report on WhatsApp | — | — | ✓ |
| Staff attendance and payroll: advances, payslips, salary booked as an expense | — | — | ✓ |
| Help moving notebook records in | — | — | ✓ |
| Priority WhatsApp support | — | — | ✓ |

Prices live in `src/domain/tiers.ts` (`TIER_INFO`). **GST is not decided:** whether the prices
include GST depends on whether the business is GST-registered. Decide this before the first sale and
state it on the plans page.

## How it is enforced

- **Prescriptions:** the security rules allow writing them only in the trial, on Plus or on Pro
  (`plusAllowed`). A prescription can be changed for 24 hours, then it stays as given. Old ones stay
  readable on every plan.
- **Purchase details (batch, expiry, supplier, price paid):** the rules allow them only in the trial,
  on Plus or on Pro (`hasPurchase` / `plusAllowed`), only on deliveries (opening stock or stock added), and the
  medicine's price paid must match the delivery saved with it. What is left of each batch is an
  estimate: the count filled from the newest delivery back (oldest sold first). Medicine profit uses
  the latest price paid.
- **More than one doctor:** the rules allow adding doctors and giving tokens to an added doctor only
  in the trial or on Pro; a payment must carry its bill's doctor. After moving off Pro, the extra
  doctors are hidden and their past tokens and bills are kept. Data from before the feature reads as
  the main doctor's.
- **Patient self-token:** enforced on the server. The Cloud Function refuses unless the clinic is
  in the trial or on Pro and the owner turned it on; the rules let the owner turn it on only then.
  It needs the functions deployed once (README, "Patient self-token").
- **Reports for other periods and backups:** checked in the app only. The rules can't tell a report
  read from the reads the app needs every day, so a modified app could still read the data. The
  backup page is always open on the locked screen, so a clinic that stops paying can take its records.

- **Medicine stock:** the security rules allow stock writes only in the trial or on Plus/Pro
  (`stockAllowed` in `firestore.rules`), including turning stock tracking on. A clinic that moves
  down to Basic keeps its stock list (hidden), sales go back to amount-only, and old sales can still be
  cancelled (without restocking).
- **Staff logins:** checked in the app (Staff page blocks new invites and turning access back on
  when the plan is full). The rules do **not** count staff, so a determined owner could go over the
  limit with a modified app. This is acceptable for now; a counter document would be needed to enforce it.
- **A paid plan with no tier recorded counts as Basic.** Clinics marked paid before tiers existed
  should be updated by the admin.

## Market check (December 2026)

Secondary sources only (vendor pages, review sites, reseller listings); figures were not
confirmed with the vendors, and several sources disagree.

| Product | Entry price | With pharmacy/inventory | Source |
|---|---|---|---|
| MedPrax OPD | Free (limited); Pro ₹399/mo; 5 doctors ₹999/mo | No pharmacy stock found | [Capterra India](https://www.capterra.in/software/1327366/MedPrax-OPD), [GoodFirms](https://www.goodfirms.co/software/medprax-opd) |
| OPDly | Starter ₹499/mo (2 doctors) | Standard ₹799/mo includes pharmacy and lab | [opdly.com](https://opdly.com/blog/clinic-management-software-price-india) |
| NexOPD | Starter ₹999/mo | Includes pharmacy inventory | [nexopd.com](https://www.nexopd.com/blog/clinic-management-software-cost-india) |
| Doccure | — | Clinic plan ₹899/mo + GST (3 doctors, 6 staff) | [doccure.io](https://doccure.io/in/pharmacy-software/) |
| Softpital | — | Pharmacy module from ₹1,499/mo | [softpital.in](https://softpital.in/clinic-management-software) |
| Enthoris | — | Pharmacy sold separately: ₹799 / ₹1,499 / ₹2,499 per month | [enthoris.com](https://enthoris.com/pricing) |
| Clinicea | — | Lab and pharmacy add-on ₹499/user/month | via [opdly.com](https://opdly.com/blog/clinic-management-software-price-india) |
| Healthray | — | ₹36,000/year clinic plan incl. pharmacy; resellers list pharmacy alone at ₹29,500/yr | [healthray.com](https://healthray.com/pricing/), [IndiaMART](https://m.indiamart.com/healthray-technologies/pharmacy-software.html) |
| ZentroHMS | — | Pharmacy inventory in ₹3,999/mo plan | [zentrobyte.com](https://www.zentrobyte.com/hospital-management-software-pricing-india/) |
| Marg ERP (pharmacy billing, desktop) | ~₹6,500–₹14,000/yr per user; cloud ~₹999/user/mo | Stock is the core product | [IndiaMART](https://m.indiamart.com/margbusinesssoftwareandsolutions/billing-software.html), [ITforSME](https://itforsme.in/pricing/marg-erp-india), [SaaSRat](https://saasrat.com/products/marg-pharmaceutical-erp) |

**What this suggests**

- The market sells pharmacy/inventory as a **paid step up**: either a higher tier (OPDly ₹499 → ₹799,
  Doccure ₹899) or a separate add-on (Enthoris from ₹799/mo, Clinicea ₹499/user/mo). Gating stock behind
  Plus matches what clinics will have seen.
- Entry prices cluster at **₹399–₹999/month**. Basic at ₹499 is in the middle of that range (OPDly ₹499,
  above MedPrax ₹399, below NexOPD ₹999). Plus at ₹799 matches the cheapest tier with pharmacy we found
  (OPDly ₹799) and is below Doccure (₹899 + GST) and NexOPD (₹999). Pro at ₹999 is the price of NexOPD's
  starter, with unlimited staff and setup help on top.
- Yearly at 10× monthly follows the common "2 months free" pattern and suits clinics that prefer to pay
  once a year.

**Not validated.** No clinic has paid yet. The pilot plan in `PRODUCT-STRATEGY.md` (E3) should test
these prices with real UPI payments before they are treated as settled.
