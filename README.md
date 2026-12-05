# Macintosh — Reception Dashboard

Staff-only reception dashboard for Macintosh, Apple repair centre, Dokki — 73 Zahraa Street. Hours Sun–Thu 10 AM–8 PM (Fri/Sat closed for booking).

Desktop-first (1440px), sidebar navigation. Arabic (RTL, Egyptian Arabic) + English (LTR), default theme **Light** (Night is opt-in in Settings, persisted in localStorage).

## Demo data

All seeded data is **DEMO only**, labelled in the UI: Omar Adel / Sara Nabil, MacBook Pro 14-inch, iPhone 15 Pro, iPad Pro 11-inch, bookings BK-10312 / BK-10482 / BK-10497 / BK-10521 / BK-10526, tickets MC-10312 / MC-10482 / MC-10497. Diagnosis proposal prices are kept from the existing app: iPhone display EGP 12,400, MacBook battery EGP 8,900, iPad USB-C EGP 3,750. Inspection fee EGP 50, payable at the branch via InstaPay / Visa / Apple Pay / Vodafone Cash — accepted methods only, **no payment gateway, no real charging**.

## Admin & account approvals

- **Owner admin: Mohamed Maged.** Admin sign-in (demo): username
  `mohamedmaged` + password `1922` — demo value set by Mohamed himself; a
  real backend will replace it. No other employee may use this account.
- **Approval is for STAFF only.** A new staff account registers as Pending
  (from the "Create account" link on the login screen, or the demo form on
  the Accounts page) and CANNOT sign in (username + PIN) until the owner
  admin approves it in Admin → Accounts (Approve/Reject, with a
  notification on the decision). Pending and rejected staff cannot sign in.
- **Customers are auto-approved** — they register and sign in immediately,
  no approval step. The Customers page always shows their account status
  as Approved. Existing demo customers Omar Adel / Sara Nabil stay approved.
- A demo pending STAFF registration (Ahmed Samy, username `ahmed.samy`) is
  seeded so the approval flow is visible.

## Assistant (Gemini Flash)

The floating robot button opens the reception assistant, powered by
**Google Gemini Flash (`gemini-2.5-flash`)**. The API key is set in
Settings (stored in this browser's localStorage only) or via the
`VITE_GEMINI_API_KEY` env var — never hardcoded. Without a key it answers
from built-in replies. It answers from real reception data (tickets, stages,
warranty, EGP 50 fee, pending staff accounts) and Macintosh facts, and it executes
language/theme commands from the chat ("dark mode", "English", "الوضع الليلي").

## Run

```bash
npm install
npm run dev
npm run build
```

## Deploy

1. Push this folder to GitHub.
2. Import the repo in Vercel.
3. Set env var `VITE_CUSTOMER_APP_URL` to the deployed customer app URL (default placeholder: https://macintosh-customer-app.vercel.app — update after deploy; note the customer side will be a native mobile app, not a website, so this link is a placeholder to update later — see BACKEND.md). Optional: `VITE_GEMINI_API_KEY` for the Gemini Flash assistant (or set the key in Settings instead).
4. Deploy. `vercel.json` provides the SPA fallback rewrite to `/index.html`.

## Backend limitation (honest)

v1 is **localStorage only** (`macintosh-shared-v1`). Two Vercel domains have separate localStorage, so v1 data does **NOT** sync live between the customer and reception apps. Use Settings → Export / Import state as JSON to carry data across. See `BACKEND.md` and the TODO in `src/backend.ts` for the shared-backend next step (Supabase / Turso).

## Features

Overview (computed metrics), Appointments (search/filter, confirm/reschedule Sun–Thu 10–8 only/cancel, check-in creates a ticket, walk-in), Repair Tickets (detail, editable serial, 9-stage timeline), Device Inspection workspace (3 columns, Full vs Specific, model-specific checklists for iPhone / iPad / MacBook / iMac / Apple Watch, Pass/Fail/Damaged/Not Working/Not Tested/Not Applicable, never auto-Pass, draft/resume, review + untested acknowledgement, locked on complete), Device Internals (only values read from a named tool — iMazing / 3uTools / Apple Configurator / system_profiler), Technical Diagnosis (Genuine 12-month vs Copy 3-month warranty), Initial Inspection Report (print-friendly, `window.print`), WhatsApp delivery (manual wa.me only — never claimed automatic), Customers (warranty status + account status), Accounts (admin approvals), Reports, Notifications, Settings (language/theme, fee, branch, customer-app link, Export/Import JSON, Gemini API key), floating Gemini Flash assistant.
