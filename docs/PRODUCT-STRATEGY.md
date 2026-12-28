# MedFlow: Product Strategy, UX and Conversion Plan

Version 2, 28 Dec 2026. Replaces the 22 Dec version. The product has grown since then: three paid plans,
a doctor's screen, prescriptions, stock, lab, staff and payroll, receipts. The public page was redesigned
from this document (section 7).

Status: **pre-pilot**. No clinic has used the app in daily work yet. Nothing about customers below is
validated. Each claim is labelled:

- **Fact (founder):** stated by the founder from their own knowledge of these clinics.
- **Fact (product):** true of the app as built and tested (see TEST-REPORT.md).
- **Fact (company):** from the M2P Nexus company profile and the app's settings (`src/config/app.ts`).
- **Secondary source:** found on the web. Vendor pages and listings change and often disagree, so treat these as indicative only.
- **Measured:** measured by us, with the method stated.
- **Assumption:** our belief, not yet tested. Each important one has an experiment in section 6.

---

## 1. Business validation

### 1.1 The business and its objective

MedFlow is a subscription web app (PWA) for small clinics in India, made by **M2P Nexus, Madurai, Tamil Nadu**
(fact, company). It replaces the paper notebooks of the reception desk (OP register, fees, pharmacy book)
and adds the doctor's desk (queue, prescriptions), the pharmacy, a small lab and staff payroll on the same
records. It is sold to many clinics (multi-tenant SaaS).

M2P Nexus's stated direction is to grow from services into industry-specific SaaS products (fact, company).
MedFlow is the first of these, so it also carries the company's reputation.

Near-term objectives, in order:
1. One clinic runs a full week of OP on MedFlow instead of the notebook (pilot, PILOT.md).
2. Clinics pay after the 30-day trial.
3. The public page turns a visitor sent by WhatsApp or word of mouth into a clinic that gives its first token.

### 1.2 Target customer

| | |
|---|---|
| **Fact (founder)** | One room plus a pharmacy; one doctor; 30–50 patients in the morning and 30–50 in the evening. Specialties vary: general, paediatrics, ortho, gynaecology, dental. |
| **Fact (founder)** | Today they write S.No, name, phone, address and amount in a notebook. The pharmacy is recorded separately. |
| **Assumption** | The person who uses it all day is the receptionist or compounder; the person who decides and pays is the doctor-owner. |
| **Assumption** | Larger clinics (2–3 doctors, a small lab, 4–8 staff) are the Pro buyers. We have not spoken to one yet. |
| **Assumption** | Clinics already have an Android phone or a desktop at the desk, with mobile data that sometimes drops. |
| **Assumption** | Desk staff in Tamil Nadu may prefer Tamil on screen. The app is English only today. |

### 1.3 Pain points

| Pain | Evidence |
|---|---|
| Totalling cash and fees at night by hand | Assumption (follows from the notebook workflow; not yet heard from a clinic) |
| Not knowing who still owes money, OP and pharmacy | Assumption |
| Finding an old patient's details and last prescription | Assumption |
| Fees lost when a patient is seen but not billed | Assumption. The app now flags these (first-use review, finding 3) |
| Staff mistakes or missing cash with no record of who changed what | Assumption. Sensitive; ask carefully (E1, E5) |
| The internet goes off at the desk | Assumption. The app is built offline-first because of it |
| Patients ask for a receipt | Assumption (from the first-use review, which was our own test, not a clinic) |

### 1.4 Problem–solution fit

| Problem (assumed) | What the product does (fact, product) |
|---|---|
| Hand totals | Live session totals on Today; day close with OP, pharmacy, lab, expenses, cash in hand; share on WhatsApp |
| Dues | Part payments and "pay later"; one Dues list across OP and pharmacy |
| Finding patients | Search by name, mobile number, last 4 digits or P-number; family members on one number; duplicate check |
| Lost fees | "Seen, not billed" on Today and in the day close; "No charge" needs a reason and records who |
| Trust in staff entries | Nothing is deleted; cancellations need a reason; staff can cancel only within 12 hours; owner-only activity log |
| Unreliable internet | Every screen works offline; syncs later; the header shows Offline / Syncing |
| Receipts | Print (small receipt printer or A4) or WhatsApp for every bill and sale |

Fit is **plausible but unvalidated**. The pilot is the test.

### 1.5 Competitors

Web searches on 22 and 28 Dec 2026. Prices are as listed by each source on that date. Several are reseller or
directory listings, some mislabel rupees as dollars, and none were checked with the vendor.

**Direct: clinic and OPD software (monthly SaaS)**

| Product | What it is | Price seen | Source |
|---|---|---|---|
| OPDly | OPD tokens, billing, pharmacy POS | ₹499 / ₹799 / ₹1,199 a month billed yearly (same listing also shows $6 / $9) | [SoftwareSuggest](https://www.softwaresuggest.com/opdly), [Techjockey](https://www.techjockey.com/detail/opdly) |
| MedPrax OPD | OPD software | Free starter (1 doctor, 150 visits/month); ₹399 Pro; ₹999 up to 5 doctors; plus GST | [Capterra India](https://www.capterra.in/software/1327366/MedPrax-OPD) |
| Practo Ray | Practice management by Practo | Not on Practo's page; ₹1,499 (discounted from ₹1,999) on a reseller; "$15 per user" on Capterra | [Practo](https://www.practo.com/ray/contact), [Techjockey](https://www.techjockey.com/detail/practo-ray), [Capterra](https://www.capterra.com/p/167778/Ray/) |
| Salesmask Clinic | Clinic management | ₹700 / ₹1,290 / ₹3,200 a month | [SoftwareSuggest](https://www.softwaresuggest.com/salesmask-clinic) |
| Healthray | Clinic and hospital software | About ₹499 a month per user, billed yearly | [Healthray](https://healthray.com/pricing/) |
| Clinizy Care | OPD, queue, GST billing, pharmacy | "1999 a month" (listed in $, almost certainly ₹) | [GoodFirms](https://www.goodfirms.co/software/clinizy-care) |
| Eka Care, HealthPlix | EMR-first, doctor-centred | Inconsistent or "contact vendor" | [Eka Care](https://eka.care/practice-management/plan-pricing), [Capterra](https://www.capterra.com/p/10005728/HealthPlix/) |
| Market guide | — | Solo doctor about ₹1,000–₹2,000 a month plus GST; multi-doctor ₹2,000–₹6,000 | [DocIndia guide](https://www.docindia.org/guides/clinic-management-software-cost-india/) |

**Direct: local one-time licences (Tamil Nadu sellers on IndiaMART)**

Desktop, offline clinic or token software sold as a one-time licence: about ₹6,000–₹15,000 (Chennai),
₹7,999 (Coimbatore), ₹15,000 for a token system and ₹75,000 for a clinic system (Kumbakonam)
([IndiaMART listings](https://m.indiamart.com/impcat/clinic-management-software.html)). These are bought from
a local person the clinic can call. That is MedFlow's real comparison in Tamil Nadu (assumption).

**Indirect**

- The paper notebook: free, no training, never runs out of charge. **The main competitor** (fact, founder).
- General billing apps such as Vyapar, which advertise offline billing and a clinic template ([Vyapar](https://vyaparapp.in/free/ayurveda-software)).
- Excel, and the clinic's UPI app history.

### 1.6 Market gap and opportunity

| Observation | Label |
|---|---|
| Listed SaaS products lead with the doctor (EMR, appointments). MedFlow leads with the desk and the money, then adds the doctor, pharmacy and lab on the same records. | Fact (product) vs secondary sources |
| MedFlow's prices (₹499 / ₹799 / ₹999) are at the low end of the SaaS range and almost equal to OPDly's. **Price is not a differentiator.** | Secondary source |
| Few listed products state they work offline; the local desktop licences do, but don't sync to the owner's phone. MedFlow does both. | Secondary source (vendor claims) |
| One Chennai vendor argues English-only screens slow down desk staff. M2P Nexus's stated direction includes Tamil-first software. MedFlow has no Tamil yet. | Secondary source + fact (company). **Opportunity, untested (E6).** |
| A Madurai company with named phone numbers is closer to the "local person I can call" than national SaaS. | Assumption (E4, E7) |

The bet: clinics that find EMR software too much, or don't trust a far-away app with their money, but whose
notebook is costing them fees or time. **Assumption.** We have not confirmed such clinics exist in useful numbers.

### 1.7 Value proposition

> Your clinic's OP register, doctor's desk, pharmacy and cash book, on one phone.

Supporting points, all true of the product today (fact, product):
1. Works without internet, then syncs.
2. Money entries can't be deleted; every cancellation has a reason and a name. Patients seen without a bill are flagged.
3. Everyone (desk, doctor, pharmacy, lab) sees the same queue, live, on their own phone or the desk computer.
4. Day close in one tap, shared on WhatsApp; receipts on WhatsApp or printed.
5. Made in Madurai by a company you can call (fact, company: names and numbers on the page).

MedFlow is not shown to be better than any competitor. It is **different in focus**, and that needs testing (E2, E4).

### 1.8 Revenue and pricing (fact, product, see PRICING.md)

- 30-day free trial with every feature; no card; nothing charged automatically.
- Basic ₹499, Plus ₹799, Pro ₹999 a month; yearly = 10 months' price. Payment by UPI, arranged on WhatsApp; the platform admin marks the plan paid.
- A trial locks when it ends; a paid plan gets 7 days' grace. A locked clinic can still download its data.

**Challenged requirements**

| Requirement | Challenge | Recommendation |
|---|---|---|
| Prices fixed at ₹499 / ₹799 / ₹999 | Set before any clinic paid; equal to a competitor's; the Basic → Pro gap is only ₹500 although Pro includes lab and payroll | Keep for the pilot, then run E3 (ask for payment at two prices). Consider raising Pro after the first multi-doctor clinic. |
| GST "not decided" (PRICING.md) | Buyers ask "including GST?". The page cannot answer, and an invoice without GST status is a problem | **Decide before the first sale** and state it under the plans table. *(Open: founder.)* |
| Payment by UPI and manual activation | Fine at pilot scale; a bottleneck at 50+ clinics, and the owner waits for activation | Keep; measure time from "I paid" to "activated" (KPI). Add a payment link at about 20 paying clinics. |
| Data region | The page may not say "data stays in India" until the production Firestore location is confirmed as asia-south1 | Confirm in the Firebase console, then add it to the page. *(Open: founder.)* |
| Privacy notice (DPDP Act 2023) | No privacy page; first-use review finding 11 | Needs a legal check; don't publish an invented policy. *(Open: founder.)* |

### 1.9 Objections and trust barriers (assumptions; answers are facts)

| Objection | Answer in the product | Where on the page |
|---|---|---|
| "Internet is not reliable here" | Offline-first, with an Offline/Syncing indicator | Q&A |
| "My staff will misuse it" | No deletes; reasons for cancellations; 12-hour staff limit; activity log; unbilled patients flagged | Q&A |
| "Who can see my patients?" | Only people the owner adds, each with their own OTP login; access can be turned off | Q&A |
| "What if I stop paying, or you close?" | Backup and Excel download at any time, even after the plan ends | Q&A |
| "Do I need a new phone or an install?" | Opens in the browser; can be added to the home screen | Q&A |
| "My staff can't learn software" | Clinic words on screens; in-app guide; printable staff guide; owner set-up list | Q&A |
| "How much?" | Three prices, yearly prices, what each plan has | Plans table |
| "Which plan do I need?" | **Every plan starts with the same 30-day trial with everything; choose at the end** | Under the plans table |
| "Who is behind this?" | M2P Nexus, Madurai; email and phone numbers | "Who makes MedFlow" |
| "Is it safe?" | Google Cloud (Firebase); per-clinic security rules; nothing deleted | Q&A (data region only once confirmed) |
| "Does it do X?" | Honest "not yet" list | "What it does not do yet" |

**Not used, because none exist yet:** testimonials, client logos, ratings, customer counts, "trusted by" lines.

### 1.10 Conversion goals

- **Primary:** a clinic starts the trial and **gives its first token** (an account with no token doesn't count).
- **Secondary:** calls or messages M2P Nexus; opens the plans table; returns for a second day.
- **Business goal after the trial:** marked paid.

### 1.11 KPIs (no baseline yet; first targets are guesses to revise after the pilot)

| KPI | Definition | First target |
|---|---|---|
| Page → trial | `trial_cta_click` ÷ `landing_view` (first visits) | Measure first |
| Activation | Clinics that give ≥ 1 token within 24 h of sign-up ÷ sign-ups | 70% |
| Set-up completion | Owners who finish all 5 "Get your clinic ready" steps in week 1 ÷ activated | 50% |
| Notebook replacement | Clinics with tokens on ≥ 5 of their first 7 open days | 50% of activated |
| Session coverage | Tokens per session ÷ patients the clinic says it sees | ≥ 80% by day 7 |
| Unbilled rate | "Seen without a bill" ÷ done patients, week 2 | < 5% |
| Day close use | Days with the day close opened ÷ active days | 50% |
| Trial → paid | Clinics marked paid ÷ trials that reached day 30 | 30% (guess) |
| Time to activate a paid plan | From the owner's "paid" message to the admin marking it | < 2 hours |
| Speed of the public page | Largest contentful paint on a mid-range phone, slow 4G (Lighthouse mobile) | < 2.5 s |

### 1.12 Facts vs assumptions: summary

Verified: what the product does (tests), prices (code), who makes it (company profile), page speed (measured).
**Not verified:** every customer pain, the buyer and user roles, willingness to pay, Tamil preference, the
competitors' current prices, and whether the page explains the product to an owner (E4).

---

## 2. UX strategy

### 2.1 Personas (proto-personas from the founder's description and our own first-use test; not research)

| Persona | Context | Needs | Fears |
|---|---|---|---|
| **Desk staff** (receptionist / compounder) | Standing, one hand, between patients, all session | Speed, big targets, no blame | Being blamed for missing cash; making a mistake in front of the doctor |
| **Doctor-owner** | Glances between patients; closes the day at night; decides and pays | Control without data entry; past visits and prescriptions in front of them | Fees lost; staff misuse; data lost; wasting money on software staff won't use |
| **Pharmacist / lab staff** (Plus, Pro) | Works from the doctor's prescription or test order | The order is there without walking to the doctor; prices fill in | Wrong medicine; result read wrongly |
| **Visitor evaluating** (often the owner, sometimes a relative who "knows computers") | Opens a link sent on WhatsApp, on a phone, often on mobile data | Understand in seconds; know the price; know who to call | Hidden costs; a far-away company that disappears |
| **Platform admin** (the founder) | Activates clinics, marks payments, reads feedback | One place for all clinics | Fraud on SMS sign-in; unpaid clinics |

### 2.2 Jobs to be done

- When a patient walks in, I want to give the next number and find their old record in seconds, so the queue keeps moving. *(desk)*
- When a patient pays, I want to record cash or UPI and anything still due, and give a receipt, so I'm not blamed at night. *(desk)*
- When I call a patient in, I want their reason, readings and last prescription in front of me, so I don't ask again. *(doctor)*
- When the day ends, I want to know what came in, what went out and what should be in the drawer, without adding up pages. *(owner)*
- When I'm away, I want to see that the clinic ran and nothing was quietly cancelled or left unbilled. *(owner)*
- When someone sends me a link to clinic software, I want to know in a minute what it replaces, what it costs and who is behind it, so I can decide whether to try it tonight. *(visitor)*

### 2.3 Journeys

**Visitor → activated clinic**

| Step | What happens | Friction / abandonment risk | Fix |
|---|---|---|---|
| 1. Link | Opens a link from WhatsApp, on mobile data | Blank screen while the app downloads (measured 2.8 s on slow 4G, 5.5 s on 3G, see 7.1) | **Fixed:** the page is pre-rendered into the HTML |
| 2. Preview | WhatsApp shows a link preview | No preview image before | **Fixed:** preview image and description |
| 3. Understand | Headline, who it's for, what moves from the notebook | Too much product to explain | One register-style day list; the notebook columns as the anchor |
| 4. Price | Looks for the price | Before: hidden. Then: three cards | **Fixed:** comparison table, plus "start with everything, choose later" |
| 5. Trust | Who is behind it | Not answered before | **Fixed:** "Who makes MedFlow" with real names and numbers |
| 6. Start | Mobile number → OTP → 3 fields | OTP SMS may not arrive | Resend timer exists; watch the SMS failure rate in Firebase |
| 7. Set up | Lands on Today | Empty screen | "Get your clinic ready" list (5 steps) |
| 8. First token | Registers a patient | — | **Activated** |

**Returning clinic:** opens from the home screen → Today (already signed in; the public page is skipped, see 7.3)
→ tokens and bills all session → day close → share on WhatsApp.

### 2.4 Information architecture and sitemap

```
/                     Public page (signed out) · Today (signed in)
  #plans              Plans and prices (linked from the header)
  #questions          Questions clinics ask first
  #who                Who makes MedFlow
/signin               Sign in / start the trial → set up clinic (first time)
/t/:clinicId          Patient self-token (QR in the waiting room; no login)
Today | Doctor | Patients | Pharmacy | Reports | More      (signed-in app)
  More                Dues, Expenses, Lab, Staff, Help, Account; owner settings
/admin                Platform admin (admin claim only)
```

The public site is one page on purpose: the visitor arrives from a link on a phone, and one scrolling page
with three anchors needs no menu. A second page only earns its place once there is real content for it
(a privacy page after the legal check; a Tamil page after E6).

### 2.5 Public page flow (priority of actions)

1. **Start the 30-day free trial** (primary; hero and closing band).
2. **See plans and prices** (header link and hero secondary button, for visitors not ready to start).
3. **Call or message M2P Nexus** (in "Who makes MedFlow"; WhatsApp button only when a support number is set).
4. Sign in (header, for returning users).

### 2.6 Wireframe (mobile first; desktop places the picture beside the hero text)

```
[■ MedFlow]                         Plans   Sign in
───────────────────────────────────────────────────
H1  Your clinic's OP register, doctor's desk,
    pharmacy and cash book, on one phone.
    For clinics in India with … Works when the
    internet goes off.
    [Start the 30-day free trial]
    [See plans and prices]
    No card. After the trial: ₹499 / ₹799 / ₹999 a month.
    Made in Madurai by M2P Nexus.
            [ phone: Today screen ]
───────────────────────────────────────────────────
A day at your clinic            (ruled register; margin column)
 Reception │ find, register, token…      Replaces: OP notebook
 Doctor    │ reason, readings, Rx…  Plus Replaces: Rx pad
 Pharmacy  │ queue, prescription…   Plus Replaces: pharmacy book
 Lab       │ order, results…         Pro Replaces: lab register
 Fees      │ cash/UPI, receipts…         Replaces: receipt book
 Night     │ day close…                  Replaces: totalling
───────────────────────────────────────────────────
Plans and prices                (one table, not three cards)
           Basic   Plus   Pro
           ₹499    ₹799   ₹999 a month
 rows …     ✓       ✓      ✓
 Every plan starts with the same 30-day trial with everything.
 [Start the 30-day free trial]
───────────────────────────────────────────────────
Questions clinics ask first     (Q / A list)
───────────────────────────────────────────────────
Who makes MedFlow               M2P Nexus, Madurai · email · phones
What it does not do yet         (plain list)
───────────────────────────────────────────────────
[Try it with one session]       [Start the free trial]
footer
```

---

## 3. Visual design system

Direction: **the clinic's register, kept neatly.** The product replaces a ruled notebook, so the page uses a
register's own devices: ruled rows, a margin column, tabular figures, ink-green type. No cards for content,
no gradients, no glass, no illustrations that don't show the product.

| Token | Value | Why |
|---|---|---|
| Brand ink | `#155c49` (brand-700), `#0f4638` (brand-800) | Register-ink green; 7:1 on white |
| Margin rule | `brand-200` 2px vertical line | A register's margin line; used only where a list has a "who" column |
| Neutrals | Tailwind stone (warm grey); page `stone-100`, panels white | Paper-like; panels separate without shadows |
| Body text | `stone-900`; secondary `stone-600` (≥ 4.5:1 on page and panels) | Readable in bright clinics |
| Type | System UI font (Roboto on Android); tabular figures for money and tokens | No font download; no layout shift; works offline; Tamil glyphs come from the system |
| Type scale | 14 / 16 / 18 / 24 / 30 / 48 px (Tailwind sm → 5xl) | Few steps, clear hierarchy |
| Spacing | 4px base (Tailwind); sections 48px mobile / 64px desktop | One rhythm |
| Grid | One column to 768px; hero two columns from 768px; max width 1024px | Reading length ≤ 75 characters |
| Radius | 8px panels and buttons; 6px chips | One radius family |
| Surfaces | Flat, 1px borders; no shadows except floating prompts | Less noise |
| Touch targets | ≥ 44px | One-handed use |
| States | Hover darkens; 2px focus outline with offset; disabled 50% | Visible keyboard focus everywhere |
| Motion | State feedback only; smooth scroll to anchors off under `prefers-reduced-motion` | Never decorative |
| Logo | A ruled register page with a medical cross | The product's job |

Components: `Button`, `Card` (app only), `Stats`, `TextField`, `SelectField`, `Notice`, `PageHeader`. The public
page uses plain sections, tables and lists instead of `Card`.

---

## 4. Conversion and analytics

### 4.1 CTAs and honesty rules

- Primary: **Start the 30-day free trial** (hero, under the plans table, closing band).
- Secondary: **See plans and prices** (anchor), **call or WhatsApp M2P Nexus**.
- No countdowns, fake scarcity, pre-ticked boxes, hidden prices, "most popular" badges without data, or confirm-shaming.
- The page says what the app does not do.

### 4.2 Analytics events

`src/lib/track.ts` sends events to `window.dataLayer` **only if a tracker has been added** (none is installed;
choosing one is a privacy decision under the DPDP Act 2023). Events never carry patient names or phone numbers.

| Event | When | Properties | Status |
|---|---|---|---|
| `landing_view` | Public page shown | `referrer`: direct / whatsapp / search / other | Wired |
| `trial_cta_click` | A trial button | `position`: hero / plans / footer | Wired |
| `plans_cta_click` | "See plans and prices" or header "Plans" | `position` | Wired |
| `contact_click` | Phone, email or WhatsApp link | `channel` | Wired |
| `otp_sent` / `otp_verified` | Sign-in steps | — | Defined |
| `clinic_created` | Set-up form saved | specialty | Defined |
| `first_token_given` | First token | minutes since `clinic_created` | Countable from Firestore now |
| `setup_step_done` | A "Get your clinic ready" step ticks | `step` | Defined |
| `plan_marked_paid` | Admin marks paid | tier | Countable from Firestore now |

Funnel: `landing_view → trial_cta_click → otp_verified → clinic_created → first_token_given → day-7 active → plan_marked_paid`.

### 4.3 A/B hypotheses (run only with enough traffic; at pilot scale, use E4 interviews)

| # | Hypothesis | Change | Primary metric | Guardrail |
|---|---|---|---|---|
| H1 | Naming the notebook makes the product clearer than feature language | Hero "Your clinic's OP register…" vs "Clinic software for tokens, billing, pharmacy and lab" | Trial CTA rate | Activation rate |
| H2 | "Start with everything, choose later" reduces plan anxiety | Line under the plans table shown vs hidden | Trial CTA rate from #plans | Trial → paid |
| H3 | A named local company builds trust | "Who makes MedFlow" above vs below the Q&A | Contact clicks + trial rate | — |
| H4 | The "does not do yet" list filters poor-fit trials | Shown vs hidden | Day-7 retention | Trial CTA rate |
| H5 | Tamil headline helps Tamil Nadu visitors | Tamil vs English hero for visitors with a Tamil browser language | Trial CTA rate | Activation |

---

## 5. Engineering (public page)

| Area | Decision |
|---|---|
| Architecture | Same React components; `LandingPage` stays the single source. A build step renders it to static HTML (`scripts/prerender.mjs`) and places it in `index.html`. |
| Returning users | A tiny inline script hides the static page when the visitor is on another address or has signed in on this device (`medflow.session` in localStorage), so the app's own screens show without a flash. |
| Core Web Vitals | Static HTML paints before any JavaScript; hero image has width/height and high fetch priority; system fonts; no layout shift. |
| SEO | Title, description, canonical, Open Graph and Twitter tags, preview image, JSON-LD `SoftwareApplication` with the three offers (generated from `tiers.ts`) and the publisher `Organization`; `robots.txt` with sitemap; `sitemap.xml`. |
| States | The page has no data loading. Buttons have hover, focus and pressed states. The support WhatsApp button appears only when configured. |
| Security | No new dependencies in the app. Contact links use `tel:`, `mailto:` and `wa.me`. External links use `rel="noreferrer"`. No third-party scripts. |
| Preserved | All app behaviour, routes and tests are unchanged. |

---

## 6. Validation experiments (cheapest first)

| # | Question | Experiment | Pass signal |
|---|---|---|---|
| E1 | Is the pain real, and which one hurts most? | 8–10 in-person conversations with owners and desk staff. Ask about the last time cash didn't match, a due was forgotten or a fee was missed. Don't pitch. | ≥ 5 describe a specific recent incident unprompted |
| E2 | Will a clinic use it daily? | The pilot (PILOT.md): one clinic, 2 weeks, notebook kept beside it | Tokens on ≥ 5 of 7 days in week 2 |
| E3 | What will they pay? | At the end of the pilot, offer two real prices and ask for payment by UPI, not opinion | At least 1 payment |
| E4 | Does the page explain the product? | Show the page to 5 owners for 30 seconds, then ask: what does it do, who is it for, what does it cost, who makes it? | 4 of 5 answer all four |
| E5 | Is staff accountability a buying reason or a threat? | In E1, ask owners and staff separately about the activity log and the unbilled flag | Owners value it; staff don't object strongly |
| E6 | Do desk staff want Tamil? | In E1, show the Today screen with Tamil labels (a paper mock-up is enough) | ≥ 3 of 5 desk staff choose Tamil |
| E7 | Does "made in Madurai" matter? | In E4, ask what made them trust or distrust the page | Mentioned by ≥ 2 of 5 |

Until E1–E4 are done, nothing in this document counts as validated.

---

## 7. Audit of the public page (28 Dec 2026)

Inspected the rendered page at 360px (phone), 768px (tablet) and 1280px (desktop): full-page screenshots, an
automated WCAG 2.2 AA check (axe-core) at each width, horizontal-overflow and tap-target checks, and a browser
test (`tests/e2e/landing.e2e.cjs`, 13 checks) on a production-style build.

### 7.1 Speed (measured)

Same build server for both; mobile emulation; median of runs.

| | Before | After |
|---|---|---|
| Content appears, slow 4G (1.6 Mbps, 150 ms, 4× CPU), 3 runs | 2.6–2.9 s (blank until then) | **0.67–0.70 s** |
| Content appears, 3G (750 kbps, 300 ms, 4× CPU), 3 runs | 5.4–5.5 s | **1.2–1.25 s** |
| Lighthouse mobile, real throttling: performance | 77–80 | **96** |
| Lighthouse: largest contentful paint | 3.9–4.2 s | **1.6 s** |
| Lighthouse: layout shift | 0 | 0 |
| Lighthouse: accessibility / SEO | 100 / 100 | 100 / 100 |

Best practices stays at 96 only because this test environment blocks a Google script (a console error); that
does not happen on the real site. Not measured: real devices and real networks (field data). Check the Core
Web Vitals report in Google Search Console once the site has traffic.

### 7.2 The five questions

| A first-time visitor asks | Answered by | Evidence it works |
|---|---|---|
| What does it offer? | Headline; "A day at your clinic" with what each part replaces | Our reading only. **E4 (5 owners) not done.** |
| Who is it for? | "For clinics in India with a reception desk, a pharmacy and one or more doctors" | Same |
| Why choose it? | Offline; nothing deleted; unbilled patients flagged; one queue for everyone; made locally | Same; no comparison claims are made |
| Why trust it? | Real company, place, phone numbers and email; data download any time; honest "not yet" list; no fake proof | Same |
| What next? | Start the trial (3 places); see plans; call or write | Same |

### 7.3 Perspectives

| Perspective | What we checked | Finding |
|---|---|---|
| First-time visitor (phone, WhatsApp link) | Link preview; blank-screen time; headline, price and company above the fold or one tap away | Preview image and description added; content in 0.7 s on slow 4G; price line and "Made in Madurai by M2P Nexus" under the buttons |
| Returning user | Opening the home screen icon, or `/signin` directly | The public page never flashes (tested): an inline flag skips it for anyone signed in on the device |
| Business owner | "Which plan?", "per doctor?", "what if I stop?", "who do I call?" | One price per clinic; start with everything and choose later; data download; two phone numbers |
| Senior product designer | Card grids, repeated 3-column layouts, decoration, hierarchy, states, focus | Six-card grid and three plan cards replaced by a ruled list and one comparison table; shared plan rows said once; sticky plan header on phones; one radius and border family; visible focus on every link |

### 7.4 Issues found and fixed

| # | Issue | Business impact | Priority | Status |
|---|---|---|---|---|
| 1 | Blank screen until all app code (≈ 450 kB) and the sign-in check loaded: 2.8 s slow 4G, 5.5 s 3G | Visitors on mobile data leave before seeing anything; slower search ranking | High | Fixed: pre-rendered HTML |
| 2 | "Who is behind this?" unanswered | Owners won't trust an unknown company with fees and patient records | High | Fixed: "Who makes MedFlow" with real details |
| 3 | No link preview image | WhatsApp is the main channel; a bare link gets fewer taps | High | Fixed: 1200×630 preview of the real screen |
| 4 | Plans as three cards, 18 rows, mostly identical | Hard to see differences; plan anxiety | Medium | Fixed: one table of differences; shared features in one line; "choose later" |
| 5 | The notebook table and the six day cards said the same thing twice | Longer page, more to read | Medium | Fixed: merged into one register list with "Replaces …" |
| 6 | No structured data, canonical or sitemap | Search engines can't show prices or publisher | Medium | Fixed (JSON-LD, canonical, sitemap, robots) |
| 7 | Hero buttons wrapped onto two lines at tablet width | Looks broken on tablets | Medium | Fixed |
| 8 | React preloaded a company logo that doesn't exist (404, broken image in the static page) | Wasted data; a broken image on first paint | Low | Fixed |
| 9 | Plans table had a header cell marked as data | Screen readers announce rows poorly | Low | Fixed |
| 10 | No analytics events | Funnel can't be measured | Medium | Events wired; **no tracker installed (privacy decision)** |

### 7.5 Open (needs the founder)

| # | Item | Why it matters |
|---|---|---|
| A | GST: are prices with or without GST? | First question after the price; needed on invoices |
| B | Confirm the production Firestore location (asia-south1) | Lets the page say "your data stays in India" |
| C | Privacy notice (DPDP Act 2023), after a legal check | Required for patient data; trust |
| D | Choose and add an analytics tool with consent | Measure the funnel and run H1–H5 |
| E | Set `VITE_SUPPORT_PHONE` for production | Shows the WhatsApp question link |
| F | Run E4 (5 owners, 30 seconds) | The only real test of whether the page explains the product |
| G | Add the company logo file (`public/brand/company-logo.png`) | Shown in app footers; the public page names the company in text |
| H | Test on a real iPhone and a low-end Android phone | Only Chromium was tested |
