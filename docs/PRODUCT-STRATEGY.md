# MedFlow: Product Strategy, UX and Conversion Plan

Status: **pre-pilot**. No clinic has used the app yet, so almost everything about customers below is an
assumption to test, not a finding. Each claim is labelled:

- **Fact (founder):** stated by the founder from their own knowledge of these clinics.
- **Fact (product):** true of the app as built and tested.
- **Secondary source:** found on the web; vendor pages and listings change, so treat it as indicative.
- **Assumption:** our belief, not yet tested. Each one has an experiment in section 6.

---

## 1. Business validation

### 1.1 The business and its objective

MedFlow is a subscription web app (PWA) for small clinics in India. It replaces the paper notebooks used
for the OP register, fee collection and pharmacy sales. It is sold to many clinics (multi-tenant SaaS).

Near-term objective: prove that **one clinic runs a full week of OP on the app instead of the notebook**,
then prove that clinics **pay** after the free trial.

### 1.2 Target customer

| | |
|---|---|
| **Fact (founder)** | One room plus a pharmacy; one doctor; 30–50 patients in the morning and 30–50 in the evening. Specialties vary: general, paediatrics, ortho, gynaecology, dental. |
| **Fact (founder)** | Today they write S.No, name, phone, address and amount in a notebook. The pharmacy is recorded separately. Payments are recorded now; UPI collection may come later. |
| **Assumption** | The person who uses it all day is the receptionist or compounder; the person who decides and pays is the doctor-owner. |
| **Assumption** | Clinics already have an Android phone at the desk with mobile data that sometimes drops. |

### 1.3 Pain points

| Pain | Evidence |
|---|---|
| Totalling cash and fees at night by hand | **Assumption** (likely from the notebook workflow, not yet heard from a clinic) |
| Not knowing who still owes money, OP and pharmacy | **Assumption** |
| Finding an old patient's details | **Assumption** |
| Staff mistakes or missing cash with no record of who changed what | **Assumption**. This is sensitive and must be asked carefully (section 6, E1). |
| The internet goes off at the desk | **Assumption**. The app is built offline-first because of it. |

### 1.4 Problem–solution fit

| Problem (assumed) | What the product does (fact, product) |
|---|---|
| Hand totals | Live session totals on Today; day close with OP, pharmacy, expenses, cash in hand; WhatsApp share |
| Dues | Part payments and "pay later"; Dues list across OP and pharmacy |
| Finding patients | Search by name, mobile number, last 4 digits or P-number; family members on one number |
| Trust in staff entries | Nothing is deleted; cancellations need a reason; staff only within 12 hours; owner-only activity log |
| Unreliable internet | Every screen works offline; syncs later; header shows Offline / Syncing |

Fit is **plausible but unvalidated**. The pilot in [PILOT.md](PILOT.md) is the test.

### 1.5 Competitors

Found with two web searches on 22 Dec 2026. Prices are as listed by the source on that date; several sources
disagree, and some are other vendors' marketing pages, so none of this is verified.

| Product | What it is | Price seen | Source |
|---|---|---|---|
| MedPrax OPD | OPD software | Free starter (1 doctor, 150 visits/month); ₹399/month Pro; ₹999/month up to 5 doctors; plus GST | [Capterra India](https://www.capterra.in/software/1327366/MedPrax-OPD), [SaaSworthy](https://www.saasworthy.com/product/medprax-opd) |
| Practo Ray | Practice management by Practo | Figures from about ₹999 to ₹1,499/month and ₹11,988/year are quoted; inconsistent | [Practo](https://www.practo.com/for-doctors/ray), [Capterra India](https://www.capterra.in/software/167778/ray) |
| Eka Care | EMR and practice management | Plans quoted from about ₹9,999/year upward; inconsistent between listings | [Eka Care plans](https://eka.care/practice-management/plan-pricing), [Capterra](https://www.capterra.com/p/10006107/Eka-Care/) |
| HealthPlix | EMR for doctors | "Contact vendor" on Capterra | [Capterra](https://www.capterra.com/p/10005728/HealthPlix/) |
| Clinizy Care | Clinic software | From ₹1,999/month | [GoodFirms](https://www.goodfirms.co/software/clinizy-care) |
| Healthray | Clinic/hospital software | Per-user plans from about ₹499–₹699/month | [Healthray pricing](https://healthray.com/pricing/) |
| General market | Guide article | Solo-doctor plans about ₹1,000–₹2,000/month plus GST | [DocIndia guide](https://www.docindia.org/guides/clinic-management-software-cost-india/) |

**Indirect competitors (fact, founder):** the paper notebook itself. Also Excel, and the clinic's UPI app
history. The notebook is free, needs no training and never runs out of charge. It is the real competitor.

### 1.6 Market gap and opportunity (assumptions)

Most listed products centre on the **doctor**: prescriptions, EMR, appointments. MedFlow centres on the
**reception desk and the money**: tokens, fees, dues, pharmacy sales, day close, and staff accountability.
Working offline is a core design decision, not an add-on.

The gap we are betting on is clinics that find EMR software too much, but whose notebook is costing them
money or time. **Assumption.** We have not confirmed that such clinics exist in useful numbers.

### 1.7 Value proposition

> The OP register, cash book and pharmacy book of your clinic, on one phone.

Supporting points, all true of the product today:
1. Works without internet.
2. Money entries can't be deleted, and every cancellation has a reason and a name.
3. Day close in one tap, shareable on WhatsApp.
4. Nothing to install; runs on the phone already at the desk.

It is not yet "better" than any competitor on evidence. It is **different in focus**, and that difference
needs testing (E2).

### 1.8 Revenue and pricing

- **Fact (product):** 30-day free trial. The platform admin marks a clinic paid until a date. A trial locks
  when it ends; a paid plan gets 7 days' grace after its end date. A locked clinic can still download its data. No payment
  gateway yet; payment is manual (for example UPI), and nothing is charged automatically.
- **Not decided:** the price. ANALYSIS.md suggested ₹299–₹599/month as an example. The secondary sources above
  put comparable tools at roughly ₹399–₹2,000/month.
- **Challenge:** "price to be decided" is the weakest requirement in the business today. Without a price, the
  public page cannot answer the most important objection, and trial-to-paid cannot be measured. Pick a
  launch price before the first pilot ends (E3). *(Done: Basic ₹499, Plus ₹799, Pro ₹999 a month, shown on the public page from `src/domain/tiers.ts`.)*

### 1.9 Objections and trust barriers (assumptions; answers are facts)

| Objection | Answer in the product | Where it is answered |
|---|---|---|
| "Internet is not reliable here" | Offline-first, with an Offline/Syncing indicator | Public page, Q1 |
| "My staff will misuse it" | No deletes, reasons for cancellations, 12-hour staff limit, activity log | Public page, Q2 |
| "Who can see my patients?" | Only people the owner invites; access can be turned off | Public page, Q3 |
| "What if I stop paying / the company closes?" | Full backup and Excel patient list download, even when locked | Public page, Q4 |
| "Do I need a new phone / an app install?" | Opens in the browser; can be added to the home screen | Public page, Q5 |
| "My staff can't learn software" | Clinic words on screens; in-app guide; printable staff guide | Public page, Q6 |
| "How much?" | **Not answerable until a price is set** | Public page, "What does it cost?" |
| "Who is behind this?" | **Not answered.** No company name, address or founder story on the page yet | Gap. Needs real details from the founder. |
| "Will my data be safe?" | Google Cloud (Firebase) hosting, per-clinic security rules | Mentioned in this doc only. The data region depends on the Firebase project setup (asia-south1 recommended) and must be confirmed before it is claimed publicly. |

### 1.10 Conversion goals

- **Primary:** a clinic starts the trial. This means: phone OTP verified, clinic created, **first token given**.
  Creating an account without giving a token is not counted as a start.
- **Secondary:** asks a question on WhatsApp (when `VITE_SUPPORT_PHONE` is set); returns for a second day.
- **Business goal after the trial:** marked paid.

### 1.11 KPIs (none have a baseline yet)

| KPI | Definition | First target (a guess to revise after the pilot) |
|---|---|---|
| Activation | Clinics that give ≥ 1 token within 24 h of sign-up ÷ sign-ups | 70% |
| Notebook replacement | Clinics with tokens on ≥ 5 of their first 7 open days | 50% of activated |
| Session coverage | Tokens per session ÷ patients the clinic says it sees | ≥ 80% by day 7 |
| Day close use | Days with the Reports screen opened ÷ active days | 50% |
| Trial → paid | Clinics marked paid ÷ trials that reached day 30 | Set once a price exists |
| Support load | WhatsApp questions per clinic in week 1 | Track only |

The pilot daily check sheet ([pilot-daily-check.csv](pilot-daily-check.csv)) collects the first numbers by hand.

---

## 2. UX strategy

### 2.1 Personas (proto-personas from the founder's description; not research)

**Receptionist / compounder.** Uses the app all session, standing, one hand, between patients. Needs speed
and big targets. Worries about blame for missing money. *Assumption.*

**Doctor-owner.** Glances at totals between patients and closes the day at night. Decides to buy. Wants
control without doing data entry. *Assumption.*

**Platform admin (the founder).** Activates clinics, marks payments, reads feedback. *Fact (product).*

### 2.2 Jobs to be done

- When a patient walks in, I want to give them the next number and find their old record in seconds, so the
  queue keeps moving.
- When a patient pays, I want to record cash or UPI and any amount still due, so I'm not blamed at night.
- When the day ends, I want to know what came in, what went out and what cash should be in the drawer,
  without adding up pages.
- When I'm away, I want to see that the clinic ran and nothing was quietly cancelled.

### 2.3 Journeys

**New clinic (acquisition → activation)**
1. Hears about it from the founder, often in person or on WhatsApp → opens the link.
2. Public page: understands what it is, who it is for and what it doesn't do → "Start the 30-day free trial".
3. Mobile number → OTP → clinic name, doctor, specialty (3 fields; the rest is folded away) → Today.
4. Registers the first patient → gives token 1. **Activated.**

**Friction points and fixes**

| Point | Risk | Fix |
|---|---|---|
| Landing on a bare "Sign in" screen | Doesn't know what this is; leaves | **Fixed:** public page at `/` |
| OTP SMS doesn't arrive | Drop-off at step 3 | Resend timer exists. Watch the Firebase Auth SMS failure rate in the console. |
| Seven-field set-up form | Abandonment | **Fixed:** 3 fields shown, 4 optional fields folded |
| Empty Today screen after set-up | Doesn't know the next step | Empty state says "Find a patient above and tap Give token, or register a new patient" |
| Price unknown | Hesitates to invest time | Open: needs a price decision |

**Returning clinic, daily use:** open from home screen → Today (already signed in) → tokens and bills all session
→ Reports → day close → share on WhatsApp.

### 2.4 Information architecture and sitemap

```
/                    Public page (signed out) · Today (signed in)
/signin              Sign in / start trial → set up clinic (first time)
Today                Queue by session · give token · bill
Patients             Search · new · profile · edit
Pharmacy             Today's sales · new sale
Reports              Day close · any period · share/export
More                 Dues · Expenses · Help & feedback · Account
  (owner only)       Clinic details · Services & fees · Staff · Activity log · Backup
/admin               Platform admin (separate, admin claim only)
```

The five bottom tabs match the five things done most often. Owner-only settings stay under More, so staff
never see them.

### 2.5 Wireframe of the public page (built from this)

```
[logo MedFlow]                                  [Sign in]
---------------------------------------------------------------
H1  The OP register, cash book and pharmacy        [ phone   ]
    book of your clinic, on one phone.             [ Today   ]
    Who it's for + 4 verbs (token, fee, dues, close)[ screen ]
    [Start the 30-day free trial] [Ask on WhatsApp] [ sample  ]
    No card · price note                            [ data    ]
---------------------------------------------------------------
What moves from the notebook     (2-column ledger table)
  S.No → token · Name/phone/address → patient · Amount → bill
  Pharmacy book → pharmacy sales · Totalling → day close
---------------------------------------------------------------
Questions clinics ask first      (objections, 2 columns on desktop)
What it does not do yet          (honest limits)
---------------------------------------------------------------
[Try it with one session]                [Start the free trial]
footer
```

Design intent: a **table** is used for the notebook comparison because the product literally replaces a ruled
register. That is the brand idea, not a decorative card grid. There are no testimonials, logos or numbers,
because none exist yet.

---

## 3. Visual design system (as built)

| Token | Value | Why |
|---|---|---|
| Brand | Register-ink green `#155c49` (700), `#0f4638` (800) | Calm and clinical without default "SaaS teal"; 7:1 on white |
| Neutrals | Tailwind stone (warm grey); page `stone-100`, panels white | Paper-like, so white panels separate from the page without shadows |
| Body text | `stone-900`; secondary `stone-600` (≥ 4.5:1 on page and panels) | Readable in bright clinics |
| Type | System UI font (Roboto on Android); tabular figures for amounts and tokens | No web-font download, no layout shift, works offline |
| Radius | 8px panels and buttons; 6px chips | One radius family |
| Surfaces | Flat, 1px borders, no shadows except the floating update prompt | Fewer layers, less visual noise |
| Touch targets | ≥ 44px | One-handed use at the desk |
| Motion | Only state feedback (spinners, disclosure arrows); none under `prefers-reduced-motion` | Motion is never decorative |
| Logo | A ruled register page with a medical cross | The product's job: the clinic's register |

Reusable components: `Button` (primary/secondary/danger/ghost, `compact`), `Card`, `Stats`/`Stat`, `TextField`,
`SelectField`, `Notice`, `PageHeader`, `FullScreen`.

---

## 4. Conversion and analytics

### 4.1 CTAs

- Primary, repeated twice on the page: **Start the 30-day free trial**.
- Secondary: **Ask a question on WhatsApp**, shown only when a support number is configured.
- Sign in stays visible in the header for returning users.
- No countdowns, fake scarcity, pre-ticked boxes or hidden price. The page says what the app does not do.

### 4.2 Analytics events (defined, not yet implemented)

No analytics is installed. Adding a tracker is a product and privacy decision (DPDP Act 2023) for the founder.
Recommended: a first-party event log in Firestore or Firebase Analytics with consent. Track only these events,
with **no patient names or phone numbers**.

| Event | When | Properties |
|---|---|---|
| `landing_view` | Public page shown | referrer type (direct/WhatsApp/other) |
| `trial_cta_click` | Either trial button | position: hero / footer |
| `whatsapp_cta_click` | WhatsApp button | — |
| `otp_sent` / `otp_verified` | Sign-in steps | — |
| `clinic_created` | Set-up form saved | specialty, optional fields filled (yes/no) |
| `first_token_given` | First token for a clinic | minutes since `clinic_created` |
| `first_bill_saved` | First bill | — |
| `day_close_viewed` | Reports opened on a day with tokens | — |
| `plan_marked_paid` | Admin marks paid | — |

Funnel: `landing_view → trial_cta_click → otp_verified → clinic_created → first_token_given → (day 7 active) → plan_marked_paid`.

Several of these can already be counted without a tracker, from Firestore: clinics, first visit
`createdAt`, first bill, and plan status.

### 4.3 A/B hypotheses (run only when traffic allows; at pilot scale, interview instead)

| # | Hypothesis | Change | Metric |
|---|---|---|---|
| H1 | Naming the notebook columns makes the product clearer than feature language | Hero: "The OP register…" vs "Clinic software for tokens, billing and pharmacy" | Trial CTA click rate |
| H2 | Showing a price raises qualified sign-ups even if total sign-ups fall | Price note shown vs "told before the trial ends" | Activation rate (not sign-ups) |
| H3 | A WhatsApp question button builds trust for first-time owners | Button shown vs hidden | Sign-ups from page visits; questions asked |
| H4 | The "does not do yet" list reduces poor-fit trials | List shown vs hidden | Day-7 retention of trials |

---

## 5. Audit of the built product (22 Dec 2026)

Inspected the rendered app at 360px, 768px and 1280px wide. An automated WCAG 2.2 AA check (axe-core) ran on
the public page, sign-in and all 19 app screens at each width: no violations, no horizontal scrolling.

| Question a first-time visitor asks | Before | Now |
|---|---|---|
| What does this offer? | Not answered; only "Sign in" | Headline plus a notebook-to-app table |
| Who is it for? | Not answered | "Clinics with one doctor, a reception desk and a pharmacy" |
| Why choose it? | Not answered | Notebook replacement, offline, staff accountability, day close |
| Why trust it? | Not answered | Six objections answered with how the product works; honest limits. **Still missing: who runs it, and a price.** |
| What next? | Sign in | Start the free trial (twice), or ask on WhatsApp |

### Issues found and fixed

| # | Issue | Impact | Priority | Status |
|---|---|---|---|---|
| 1 | No public page; first visit is a sign-in form | New clinics can't learn what it is → lost sign-ups | High | Fixed |
| 2 | Set-up form shows 7 fields | Friction at the last step before activation | High | Fixed (3 shown) |
| 3 | Sign-in doesn't say new clinics start a trial there | New owners think they need an account first | Medium | Fixed |
| 4 | No `<main>` landmark on sign-in/set-up screens | Screen-reader navigation | Low | Fixed |
| 5 | Search engines would index app routes | Empty or useless results | Low | Fixed with `robots.txt`; scripts stay crawlable |
| 6 | No price | Top objection unanswered; trial→paid unmeasurable | High | **Open: founder decision** |
| 7 | No "who we are" or contact details on the page | Trust for a product handling money | High | **Open: needs real details** (name, city, support number) |
| 8 | No analytics | Funnel cannot be measured | Medium | **Open: privacy decision**; events defined above |
| 9 | Public page is rendered by JavaScript, after the Firebase bundle loads | Slower first paint on 3G; some crawlers see less | Medium | Open: pre-render the public page, or split the bundle so it loads without Firebase |
| 10 | Tested in Chromium only | Unknown issues on iPhone Safari | Medium | Open: check on a real iPhone during the pilot |

---

## 6. Validation experiments (cheapest first)

| # | Question | Experiment | Pass signal |
|---|---|---|---|
| E1 | Is the pain real, and which one hurts most? | 8–10 in-person conversations with clinic owners and receptionists. Ask about the last time cash didn't match, or a due was forgotten. Don't pitch. | ≥ 5 describe a specific recent incident unprompted |
| E2 | Will a clinic use it daily? | The pilot in PILOT.md: one clinic, 2 weeks, notebook kept beside it | Tokens on ≥ 5 of 7 days in week 2 |
| E3 | What will they pay? | At the end of the pilot, offer 2 real prices (e.g. ₹299 and ₹599/month) and ask for payment by UPI, not opinion | At least 1 payment at either price |
| E4 | Does the page explain the product? | Show the public page to 5 owners for 30 seconds, then ask "what does this do and who is it for?" | 4 of 5 answer correctly |
| E5 | Is staff accountability a buying reason or a threat? | In E1, ask owners and staff separately how they'd feel about the activity log | Owners value it and staff don't object strongly |

Until E1–E3 are done, nothing in this document counts as validated.
