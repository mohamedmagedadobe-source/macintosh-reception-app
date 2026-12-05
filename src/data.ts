// Macintosh Reception — shared data model (DEMO seed data)
// Storage key is shared with the customer app by design: "macintosh-shared-v1"
// v1 is localStorage only. See src/backend.ts and BACKEND.md for the honest
// limitation: two different Vercel domains have separate localStorage, so
// v1 does NOT sync live between the customer and reception apps.

export const STORAGE_KEY = 'macintosh-shared-v1'

export type Lang = 'ar' | 'en'
export type Theme = 'light' | 'dark'
export type ResultState = 'pass' | 'fail' | 'damaged' | 'not-working' | 'not-tested' | 'not-applicable'
export type Stage =
  | 'Booking Confirmed'
  | 'Device Received'
  | 'Initial Inspection'
  | 'Technical Diagnosis'
  | 'Waiting for Customer Approval'
  | 'Repair in Progress'
  | 'Quality Control'
  | 'Ready for Collection'
  | 'Delivered'

export const STAGES: Stage[] = [
  'Booking Confirmed',
  'Device Received',
  'Initial Inspection',
  'Technical Diagnosis',
  'Waiting for Customer Approval',
  'Repair in Progress',
  'Quality Control',
  'Ready for Collection',
  'Delivered',
]

export type AccountStatus = 'pending' | 'approved' | 'rejected'
export type AccountRole = 'customer' | 'admin' | 'staff'

/**
 * Customer / staff account.
 * APPROVAL IS FOR STAFF ONLY: a new staff account registers as `pending`
 * and CANNOT sign in (username + PIN) until the owner admin (Mohamed Maged)
 * approves it in Admin → Accounts. `rejected` staff may never sign in.
 * CUSTOMERS are auto-approved: any customer account registers as
 * `approved` and signs in immediately — no approval step exists for them.
 * The admin account is the owner account (Mohamed Maged).
 */
export interface Account {
  id: string
  name: string
  email: string
  phone: string
  role: AccountRole
  status: AccountStatus
  createdAt: string // YYYY-MM-DD
  /** Staff login username (role 'staff' only). */
  username?: string
  /** Demo-only PIN for staff login (role 'staff' only). No real credential
   *  is stored here; Mohamed sets real credentials with a real backend. */
  pin?: string
  demo?: boolean
}

export interface Customer {
  id: string
  name: string
  email: string
  phone: string
  whatsapp: string
  demo?: boolean
}

export interface Device {
  id: string
  customerId: string
  category: 'iPhone' | 'iPad' | 'MacBook' | 'iMac' | 'Apple Watch'
  model: string
  serial: string
  year?: string
  demo?: boolean
}

export interface Booking {
  id: string
  customerId: string
  deviceId: string
  deviceLabel: string
  issue: string
  date: string // YYYY-MM-DD
  time: string
  status: 'upcoming' | 'active' | 'completed' | 'cancelled'
  demo?: boolean
}

export interface TimelineEvent {
  id: string
  at: string
  stage: Stage
  note: string
  by: string
}

export interface InspectionItemResult {
  itemId: string
  result: ResultState | ''
  note: string
}

export interface DeviceInternals {
  toolName: string
  batteryHealthPct: string
  cycleCount: string
  maxCapacity: string
  heatingOrDrain: string
  storageTotal: string
  storageUsed: string
  storageFree: string
  ram: string
  systemHealth: string
}

export interface Diagnosis {
  confirmedFault: string
  notes: string
  recommendedRepair: string
  estimatedCost: string
  estimatedTime: string
  requiredParts: string
  genuinePrice: string
  copyPrice: string
  partChoice?: 'genuine' | 'copy' | ''
}

export interface SelfCheckItem {
  itemId: string
  label: string
  result: string
  method: 'auto' | 'manual'
  source: string
}

export interface WhatsAppDelivery {
  id: string
  ticketId: string
  to: string
  message: string
  status: 'Draft' | 'Ready to Send' | 'Sending' | 'Sent' | 'Failed'
  at: string
}

export interface Ticket {
  id: string
  bookingId: string
  customerId: string
  deviceId: string
  stage: Stage
  statusLabel: string
  technician: string
  inspectionType: 'full' | 'specific' | ''
  reportedIssue: string
  receptionDate: string
  receptionNotes: string
  initialCondition: string
  inspectionScope: string
  checklist: InspectionItemResult[]
  photos: string[]
  internals: DeviceInternals
  diagnosis: Diagnosis
  notes: string
  communication: { at: string; channel: string; text: string }[]
  timeline: TimelineEvent[]
  inspectionComplete: boolean
  inspectionAcknowledgedUntested: boolean
  selfCheck: SelfCheckItem[]
  demo?: boolean
}

// Where a notification leads when tapped. New notifications carry an
// explicit target; older saved ones are resolved by parsing their text.
export type NotificationTarget =
  | { kind: 'accounts'; accountId: string }
  | { kind: 'ticket'; ticketId: string }
  | { kind: 'booking'; bookingId: string }
export type AppNotification = { id: string; at: string; title: string; body: string; read: boolean; target?: NotificationTarget }

export interface AppState {
  version: 1
  inspectionFee: string
  accounts: Account[]
  customers: Customer[]
  devices: Device[]
  bookings: Booking[]
  tickets: Ticket[]
  whatsapp: WhatsAppDelivery[]
  notifications: AppNotification[]
}

export const BRANCH = {
  name: 'Macintosh',
  branch: 'Dokki',
  address: '73 Zahraa Street, Dokki',
  hours: 'Sun–Thu 10 AM–8 PM',
  bookingClosed: 'Fri/Sat closed for booking',
}

export const ACCEPTED_PAYMENTS = ['InstaPay', 'Visa', 'Apple Pay', 'Vodafone Cash']

export function seedState(): AppState {
  return {
    version: 1,
    inspectionFee: 'EGP 50',
    accounts: [
      // Owner admin — Mohamed Maged. Demo login in this build: username
      // "mohamedmaged" + password "1922" (demo value set by Mohamed; a real
      // backend replaces it). No other employee may use this account.
      { id: 'ac-admin', name: 'Mohamed Maged', email: '', phone: '', role: 'admin', status: 'approved', createdAt: '2026-12-05', demo: true },
      // Existing demo customers are approved accounts — customers are
      // auto-approved on registration and never wait for approval.
      { id: 'ac-omar', name: 'Omar Adel', email: 'omar.adel@example.com', phone: '+20 100 234 5678', role: 'customer', status: 'approved', createdAt: '2026-12-01', demo: true },
      { id: 'ac-sara', name: 'Sara Nabil', email: 'sara.nabil@example.com', phone: '+20 111 908 4412', role: 'customer', status: 'approved', createdAt: '2026-12-01', demo: true },
      // One pending demo STAFF registration, so the admin can see the
      // approval flow working. Staff sign in with username + PIN, but only
      // after the owner admin approves them.
      { id: 'ac-ahmed', name: 'Ahmed Samy', username: 'ahmed.samy', email: 'ahmed.samy@example.com', phone: '+20 122 345 6789', role: 'staff', status: 'pending', createdAt: '2026-12-05', demo: true },
    ],
    customers: [
      { id: 'cu-omar', name: 'Omar Adel', email: 'omar.adel@example.com', phone: '+20 100 234 5678', whatsapp: '+20 100 234 5678', demo: true },
      { id: 'cu-sara', name: 'Sara Nabil', email: 'sara.nabil@example.com', phone: '+20 111 908 4412', whatsapp: '+20 111 908 4412', demo: true },
    ],
    devices: [
      { id: 'dv-mbp14', customerId: 'cu-omar', category: 'MacBook', model: 'MacBook Pro 14-inch', serial: 'C02DEMO84Q05', year: '2023', demo: true },
      { id: 'dv-ip15p', customerId: 'cu-sara', category: 'iPhone', model: 'iPhone 15 Pro', serial: 'F4DEMO92KD81', year: '2023', demo: true },
      { id: 'dv-ipad11', customerId: 'cu-omar', category: 'iPad', model: 'iPad Pro 11-inch', serial: 'DMPDEMO37X2', year: '2022', demo: true },
    ],
    bookings: [
      { id: 'BK-10312', customerId: 'cu-sara', deviceId: 'dv-ip15p', deviceLabel: 'iPhone 15 Pro', issue: 'Cracked display', date: '2026-12-01', time: '11:00 AM', status: 'completed', demo: true },
      { id: 'BK-10482', customerId: 'cu-omar', deviceId: 'dv-mbp14', deviceLabel: 'MacBook Pro 14-inch', issue: 'Battery drains fast', date: '2026-12-04', time: '12:00 PM', status: 'active', demo: true },
      { id: 'BK-10497', customerId: 'cu-omar', deviceId: 'dv-ipad11', deviceLabel: 'iPad Pro 11-inch', issue: 'USB-C port not charging', date: '2026-12-05', time: '10:30 AM', status: 'active', demo: true },
      { id: 'BK-10521', customerId: 'cu-sara', deviceId: 'dv-ip15p', deviceLabel: 'iPhone 14', issue: 'Battery health check', date: '2026-12-07', time: '11:30 AM', status: 'upcoming', demo: true },
      { id: 'BK-10526', customerId: 'cu-omar', deviceId: 'dv-mbp14', deviceLabel: 'Apple Watch Series 9', issue: 'Screen unresponsive', date: '2026-12-08', time: '01:00 PM', status: 'upcoming', demo: true },
    ],
    tickets: [
      {
        id: 'MC-10312', bookingId: 'BK-10312', customerId: 'cu-sara', deviceId: 'dv-ip15p',
        stage: 'Delivered', statusLabel: 'delivered', technician: 'Omar Mahmoud',
        inspectionType: 'full', reportedIssue: 'Cracked display', receptionDate: '2026-12-01',
        receptionNotes: 'Device received with cracked front glass. Customer approved display replacement.',
        initialCondition: 'Front glass cracked, frame intact, Face ID working.',
        inspectionScope: 'Full Device Inspection',
        checklist: [
          { itemId: 'iphone-display-touch', result: 'fail', note: 'Cracked glass, touch still responds' },
          { itemId: 'iphone-display-true-tone', result: 'pass', note: '' },
          { itemId: 'iphone-face-id', result: 'pass', note: '' },
        ],
        photos: [], internals: { toolName: '3uTools', batteryHealthPct: '89', cycleCount: '412', maxCapacity: '', heatingOrDrain: '', storageTotal: '256 GB', storageUsed: '180 GB', storageFree: '76 GB', ram: '', systemHealth: 'Good' },
        diagnosis: { confirmedFault: 'Cracked display', notes: 'Display assembly needs replacement.', recommendedRepair: 'Display replacement', estimatedCost: 'EGP 12,400', estimatedTime: '2–3 hours', requiredParts: 'iPhone 15 Pro display assembly', genuinePrice: 'EGP 12,400', copyPrice: '', partChoice: 'genuine' },
        notes: 'Delivered to customer after quality control.',
        communication: [{ at: '2026-12-01 11:20', channel: 'WhatsApp', text: 'Inspection report sent.' }],
        timeline: [
          { id: 't1', at: '2026-12-01 11:00', stage: 'Booking Confirmed', note: 'Booking confirmed', by: 'Reception' },
          { id: 't2', at: '2026-12-01 11:05', stage: 'Device Received', note: 'Device received at branch', by: 'Reception' },
          { id: 't3', at: '2026-12-02 15:00', stage: 'Delivered', note: 'Device delivered', by: 'Reception' },
        ],
        inspectionComplete: true, inspectionAcknowledgedUntested: true,
        selfCheck: [{ itemId: 'display', label: 'Display', result: 'Cracked', method: 'manual', source: 'Customer self-check' }],
        demo: true,
      },
      {
        id: 'MC-10482', bookingId: 'BK-10482', customerId: 'cu-omar', deviceId: 'dv-mbp14',
        stage: 'Repair in Progress', statusLabel: 'Repair in Progress', technician: 'Mohamed Essam',
        inspectionType: 'full', reportedIssue: 'Battery drains fast', receptionDate: '2026-12-04',
        receptionNotes: 'Customer reports battery drops quickly under load.',
        initialCondition: 'Good cosmetic condition, minor wear on lid.',
        inspectionScope: 'Full Device Inspection',
        checklist: [
          { itemId: 'macbook-battery-health', result: 'fail', note: 'Health 78%' },
          { itemId: 'macbook-display', result: 'pass', note: '' },
          { itemId: 'macbook-keyboard', result: 'pass', note: '' },
        ],
        photos: [], internals: { toolName: 'system_profiler', batteryHealthPct: '78', cycleCount: '689', maxCapacity: '', heatingOrDrain: 'Heats under load', storageTotal: '512 GB', storageUsed: '320 GB', storageFree: '192 GB', ram: '16 GB', systemHealth: '' },
        diagnosis: { confirmedFault: 'Degraded battery', notes: 'Battery health 78%, high cycle count.', recommendedRepair: 'Battery replacement', estimatedCost: 'EGP 8,900', estimatedTime: 'Same day', requiredParts: 'MacBook Pro 14-inch battery', genuinePrice: 'EGP 8,900', copyPrice: '', partChoice: 'genuine' },
        notes: '', communication: [],
        timeline: [
          { id: 't1', at: '2026-12-04 12:00', stage: 'Booking Confirmed', note: 'Booking confirmed', by: 'Reception' },
          { id: 't2', at: '2026-12-04 12:05', stage: 'Device Received', note: 'Device received', by: 'Reception' },
          { id: 't3', at: '2026-12-04 13:30', stage: 'Repair in Progress', note: 'Battery replacement started', by: 'Mohamed Essam' },
        ],
        inspectionComplete: true, inspectionAcknowledgedUntested: true, selfCheck: [], demo: true,
      },
      {
        id: 'MC-10497', bookingId: 'BK-10497', customerId: 'cu-omar', deviceId: 'dv-ipad11',
        stage: 'Waiting for Customer Approval', statusLabel: 'Waiting for Customer Approval', technician: 'Omar Mahmoud',
        inspectionType: 'specific', reportedIssue: 'USB-C port not charging', receptionDate: '2026-12-05',
        receptionNotes: 'Intermittent charging via USB-C.',
        initialCondition: 'Good condition, light scratches on back.',
        inspectionScope: 'Specific Inspection — Charging & Battery, Ports',
        checklist: [
          { itemId: 'ipad-charging-port', result: 'fail', note: 'Loose USB-C connection' },
          { itemId: 'ipad-battery-health', result: 'pass', note: 'Health 91%' },
        ],
        photos: [], internals: { toolName: 'iMazing', batteryHealthPct: '91', cycleCount: '210', maxCapacity: '', heatingOrDrain: '', storageTotal: '128 GB', storageUsed: '90 GB', storageFree: '38 GB', ram: '', systemHealth: 'Good' },
        diagnosis: { confirmedFault: 'Faulty USB-C port', notes: 'Port needs replacement; battery is healthy.', recommendedRepair: 'USB-C port replacement', estimatedCost: 'EGP 3,750', estimatedTime: '1–2 hours', requiredParts: 'iPad Pro 11-inch USB-C port', genuinePrice: 'EGP 3,750', copyPrice: '', partChoice: '' },
        notes: '', communication: [],
        timeline: [
          { id: 't1', at: '2026-12-05 10:30', stage: 'Booking Confirmed', note: 'Booking confirmed', by: 'Reception' },
          { id: 't2', at: '2026-12-05 10:35', stage: 'Device Received', note: 'Device received', by: 'Reception' },
          { id: 't3', at: '2026-12-05 11:40', stage: 'Waiting for Customer Approval', note: 'Diagnosis sent for approval', by: 'Omar Mahmoud' },
        ],
        inspectionComplete: true, inspectionAcknowledgedUntested: true, selfCheck: [], demo: true,
      },
    ],
    whatsapp: [
      { id: 'wa-1', ticketId: 'MC-10312', to: '+20 111 908 4412', message: 'Hello Sara Nabil, Your device has been received by Macintosh and the initial inspection has been completed. Please find your Initial Device Inspection Report attached. Repair ID: MC-10312', status: 'Sent', at: '2026-12-01 11:20' },
    ],
    notifications: [
      { id: 'n0', at: '2026-12-05 09:15', title: 'New staff account pending approval', body: 'Ahmed Samy (ahmed.samy) registered — approve or reject in Accounts.', read: false, target: { kind: 'accounts', accountId: 'ac-ahmed' } },
      { id: 'n1', at: '2026-12-05 11:40', title: 'Approval needed', body: 'MC-10497 is waiting for customer approval (USB-C port, EGP 3,750).', read: false, target: { kind: 'ticket', ticketId: 'MC-10497' } },
      { id: 'n2', at: '2026-12-04 13:30', title: 'Repair started', body: 'MC-10482 moved to Repair in Progress.', read: false, target: { kind: 'ticket', ticketId: 'MC-10482' } },
      { id: 'n3', at: '2026-12-05 10:35', title: 'Device received', body: 'iPad Pro 11-inch received for BK-10497.', read: true, target: { kind: 'booking', bookingId: 'BK-10497' } },
    ],
  }
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const s = seedState()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
      return s
    }
    const parsed = JSON.parse(raw) as AppState
    // Migration for states saved before accounts existed: seed accounts from
    // the owner admin + the existing customers (all approved).
    if (!parsed.accounts) {
      parsed.accounts = seedState().accounts
    } else {
      // Migration (2026-12-05): approval is for STAFF only. Customers are
      // auto-approved, so any pending customer becomes approved; the old
      // pending demo customer (ac-ahmed) becomes the pending demo staff
      // account instead, so the admin approval flow stays demonstrable.
      parsed.accounts = parsed.accounts.map((a) => {
        if (a.id === 'ac-ahmed' && a.role === 'customer') return { ...a, role: 'staff' as const, username: 'ahmed.samy' }
        if (a.role === 'customer' && a.status !== 'approved') return { ...a, status: 'approved' as const }
        return a
      })
    }
    return parsed
  } catch {
    return seedState()
  }
}

/** Find an account by email or phone (either identifier works for sign-in). */
export function accountByIdentifier(accounts: Account[], identifier: string): Account | undefined {
  const clean = identifier.trim().toLowerCase()
  return accounts.find((a) => a.email.toLowerCase() === clean || a.phone.replace(/[^0-9]/g, '') === clean.replace(/[^0-9]/g, ''))
}

export function saveState(s: AppState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)) } catch { /* storage full / unavailable */ }
}

export function warrantyFor(partChoice: 'genuine' | 'copy' | '' | undefined, deliveredAt: string): { months: number; label: string; start: string; end: string; status: string } {
  // Warranty activates automatically at DELIVERY — pass the delivery date,
  // not the reception date. deliveredAt is the date the device was handed
  // back to the customer (timeline "Delivered" event).
  const months = partChoice === 'copy' ? 3 : 12
  const start = deliveredAt || ''
  let end = ''
  if (start) {
    const d = new Date(start)
    if (!isNaN(d.getTime())) {
      d.setMonth(d.getMonth() + months)
      end = d.toISOString().slice(0, 10)
    }
  }
  const status = end && new Date(end) >= new Date() ? 'Active' : end ? 'Expired' : '—'
  return { months, label: partChoice === 'copy' ? 'Copy part — 3 months' : 'Genuine part — 12 months', start, end, status }
}

export function deliveryDateOf(ticket: Ticket): string {
  // Date of the "Delivered" timeline event, if any — the warranty start.
  const ev = ticket.timeline.find((e) => e.stage === 'Delivered')
  return ev ? ev.at.slice(0, 10) : ''
}

export function isBookingDay(dateStr: string): boolean {
  // Sun–Thu open (0=Sun..4=Thu), Fri/Sat closed
  const d = new Date(dateStr + 'T12:00:00')
  const day = d.getDay()
  return day >= 0 && day <= 4
}

/** Branch hours are 10 AM–8 PM. Accepts "11:00 AM", "13:30", "1:00 PM". */
export function isBookingTime(timeStr: string): boolean {
  const m = timeStr.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])?$/)
  if (!m) return false
  let h = parseInt(m[1], 10)
  const min = m[2] ? parseInt(m[2], 10) : 0
  const ap = (m[3] || '').toUpperCase()
  if (ap === 'PM' && h < 12) h += 12
  if (ap === 'AM' && h === 12) h = 0
  if (h < 0 || h > 23 || min < 0 || min > 59) return false
  const total = h * 60 + min
  return total >= 10 * 60 && total < 20 * 60 // 10:00 AM up to (not incl.) 8:00 PM
}

export function uid(prefix: string): string {
  return prefix + '-' + Math.random().toString(36).slice(2, 7).toUpperCase()
}
