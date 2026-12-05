// Backend — v1 is localStorage only.
//
// TODO: plug a shared backend here later (Supabase / Turso).
// The reception app and the customer app both read/write the same
// localStorage key ("macintosh-shared-v1") when they run in the SAME
// browser profile on the SAME origin. On Vercel they are two different
// domains, so their localStorage is separate and v1 data does NOT sync
// live between them. That is an honest, known limitation of v1.
//
// Next step (not done in v1):
//  1. Create a Supabase (or Turso) project with tables mirroring
//     src/data.ts: customers, devices, bookings, tickets, timeline,
//     whatsapp_deliveries, notifications.
//  2. Replace loadState/saveState in src/data.ts with calls in this file
//     (loadFromBackend / saveToBackend), keeping the same AppState shape
//     so the UI does not change.
//  3. Add row-level rules so staff see all tickets and a customer only
//     sees their own bookings/tickets.
//  4. Keep Export/Import JSON in Settings as a fallback carry-over until
//     the backend is live.
//
// Until then: use Settings → Export / Import state as JSON to carry data
// between the customer app and this reception app.

import type { AppState } from './data'
import { STORAGE_KEY } from './data'

export async function loadFromBackend(): Promise<AppState | null> {
  // TODO: fetch from Supabase/Turso. Returns null in v1 (localStorage wins).
  void STORAGE_KEY
  return null
}

export async function saveToBackend(_state: AppState): Promise<void> {
  // TODO: upsert to Supabase/Turso. No-op in v1.
}
