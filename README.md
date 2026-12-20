# ClinicDesk: Clinic Register & Billing

> Working name; branding to be decided.

A mobile-first, offline-first app for small clinics in India that replaces the paper notebooks
used for the OP register, cash book, dues and pharmacy sales. It is sold as a multi-clinic SaaS.

- Installs as an app on **Android, iPhone, Windows and Mac** (PWA) from one codebase
- Keeps working **without internet** and syncs when back online
- Morning / evening OP sessions, OP vs pharmacy income, cash vs UPI totals

See [docs/ANALYSIS.md](docs/ANALYSIS.md) for the full analysis, decisions, MVP scope and build plan.

| Phone | Desktop |
|---|---|
| <img src="docs/screenshots/mobile.png" width="220"> | <img src="docs/screenshots/desktop.png" width="520"> |

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19 + TypeScript + Vite + Tailwind CSS v4 |
| Routing | React Router |
| App install / offline shell | `vite-plugin-pwa` (Workbox service worker + web manifest) |
| Data, auth, sync | Firebase (Firestore with on-device persistent cache, Firebase Auth) |
| Tests / lint | Vitest + Testing Library, oxlint |
| CI | GitHub Actions: lint, test, build on every push |

## Getting started

Requires Node.js 22+.

```bash
npm install
npm run dev        # http://localhost:5173
```

The app runs without Firebase; cloud features stay off until it is configured:

1. Create a project in the [Firebase console](https://console.firebase.google.com/) and add a **Web app**.
2. Enable **Firestore** and **Authentication → Phone**.
3. Copy `.env.example` to `.env.local` and fill in the web app config values.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check and build to `dist/` (includes service worker) |
| `npm run preview` | Serve the production build locally (to test install/offline) |
| `npm test` | Run unit tests |
| `npm run lint` | Lint |
| `node scripts/generate-icons.cjs` | Re-render PWA icons from `public/favicon.svg` (needs Playwright) |

## Project structure

```
src/
  config/      product constants (name, currency, locale)
  lib/         firebase setup, formatting (₹, phone), OP session helpers, hooks
  components/  app shell (bottom tabs on phone, sidebar on desktop), shared UI
  pages/       Today (OP queue), Patients, Pharmacy, Reports, More
docs/          analysis, decisions, screenshots
```
