# BACKEND.md — Macintosh Reception app (v1)

## Honest limitation (read first)

**v1 is localStorage only.** All data lives in the browser under the key
`macintosh-shared-v1` (see `src/data.ts`).

The customer app uses the same key and the same data shape on purpose, so
the two apps *can* share data — but only when they run in the same browser
profile on the same origin.

**On Vercel the two apps are two different domains, and browsers keep
localStorage separate per origin. So v1 data does NOT sync live between
the customer app and this reception app.** A booking made in the customer
app will not appear here automatically, and a ticket updated here will not
appear there automatically.

This is not a bug in either app — it is the known limit of a localStorage
v1, and it is stated here and in the Settings screen so nobody is misled.

## Carry data across (v1 workaround)

Settings → **Export / Import state as JSON**:

1. In the app that has the newest data, Export → download the JSON file.
2. In the other app, Import → choose that file.
3. The imported state replaces local state (a confirm dialog warns first).

That is the supported v1 way to move bookings/tickets between the two apps.

## Next step: shared backend

The customer side will be a **native mobile app, not a website** — so the
shared backend is what will link that native customer app to this reception
website. `VITE_CUSTOMER_APP_URL` is therefore only a placeholder link for
now (it may later point to the native app's store / landing page) and must
be updated when the native app exists; it is not a second website that
shares this one's localStorage.

Plug a shared backend in `src/backend.ts` (currently stubbed with a TODO):

1. Create a Supabase (or Turso) project with tables mirroring `src/data.ts`:
   `customers`, `devices`, `bookings`, `tickets`, `timeline`,
   `whatsapp_deliveries`, `notifications`.
2. Replace `loadState` / `saveState` in `src/data.ts` with
   `loadFromBackend` / `saveToBackend` from `src/backend.ts`, keeping the
   same `AppState` shape so the UI does not change.
3. Add access rules: staff see all tickets; a customer only sees their own
   bookings/tickets.
4. Keep Export/Import JSON as a fallback until the backend is live.

## No payment gateway

The inspection fee (EGP 50) is shown as an accepted-methods list only
(InstaPay / Visa / Apple Pay / Vodafone Cash, payable at the branch).
No payment gateway is integrated and no real charging happens in this app.

## No chatbot here

The reception app has no chatbot. The customer app's assistant uses
Gemini Flash when a key is set *there*. Do not add an API key here.
