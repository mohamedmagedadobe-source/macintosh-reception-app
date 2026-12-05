import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AppState, AppNotification, NotificationTarget, Account, Booking, Customer, Device, STAGES, Stage, Ticket, loadState, saveState,
  isBookingDay, isBookingTime, deliveryDateOf, uid, warrantyFor, BRANCH, ACCEPTED_PAYMENTS,
} from './data'
import { t, Lang, Theme, DictKey } from './i18n'
import { getChecklist, Category, allItemIds } from './inspection'
import { GEMINI_MODEL, geminiReply, getGeminiKey, saveGeminiKey, clearGeminiKey } from './gemini'

type Page = 'overview' | 'appointments' | 'tickets' | 'inspection' | 'customers' | 'reports' | 'notifications' | 'settings' | 'accounts'
// Demo admin login for the owner (Mohamed Maged).
// Owner admin demo password, set by Mohamed himself (2026-12-05). DEMO ONLY —
// the real backend will replace it with real authentication. No other
// employee may use this account; staff sign in with their own username + PIN.
const ADMIN_USERNAME = 'mohamedmaged'
const ADMIN_PIN = '1922' // DEMO ONLY — demo PIN constant, set by Mohamed; a real backend replaces it.
type Result = '' | 'pass' | 'fail' | 'damaged' | 'not-working' | 'not-tested' | 'not-applicable'
const RESULT_KEYS: Exclude<Result, ''>[] = ['pass', 'fail', 'damaged', 'not-working', 'not-tested', 'not-applicable']
const CUSTOMER_APP_URL = (import.meta as any).env?.VITE_CUSTOMER_APP_URL || 'https://macintosh-customer-app.vercel.app'
const DIAG_TOOLS = ['iMazing', '3uTools', 'Apple Configurator', 'system_profiler']

function initials(name: string) { return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() }
function todayStr() { return new Date().toISOString().slice(0, 10) }
function waDigits(phone: string) { return phone.replace(/[^0-9]/g, '') }

export default function App() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem('macintosh-reception-lang') as Lang) || 'ar')
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('macintosh-reception-theme') as Theme) || 'light')
  const [authed, setAuthed] = useState(() => sessionStorage.getItem('macintosh-reception-staff') === '1')
  const [user, setUser] = useState(() => sessionStorage.getItem('macintosh-reception-user') || '')
  const [state, setState] = useState<AppState>(() => loadState())
  const [page, setPage] = useState<Page>('overview')
  const [selectedTicketId, setSelectedTicketId] = useState<string>(state.tickets[1]?.id || state.tickets[0]?.id || '')
  const [selectedCustomerId, setSelectedCustomerId] = useState('')
  const [focusAccountId, setFocusAccountId] = useState('')
  const [showReportFor, setShowReportFor] = useState('')
  const tr = (k: DictKey) => t(lang, k)
  const dir = lang === 'ar' ? 'rtl' : 'ltr'

  useEffect(() => { localStorage.setItem('macintosh-reception-lang', lang); document.documentElement.lang = lang; document.documentElement.dir = dir }, [lang, dir])
  useEffect(() => { localStorage.setItem('macintosh-reception-theme', theme); document.documentElement.setAttribute('data-theme', theme) }, [theme])
  useEffect(() => { saveState(state) }, [state])
  const update = (fn: (s: AppState) => AppState) => setState((s) => fn(structuredClone(s)))
  const customerById = (id: string) => state.customers.find((c) => c.id === id)
  const deviceById = (id: string) => state.devices.find((d) => d.id === id)
  const ticketById = (id: string) => state.tickets.find((x) => x.id === id)
  const logo = theme === 'dark' ? '/assets/logo-dark.png' : '/assets/logo-light.png'
  const [menuOpen, setMenuOpen] = useState(false)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const pageMeta = PAGE_META.find((m) => m.id === page) || PAGE_META[0]
  const unreadCount = state.notifications.filter((x) => !x.read).length
  function goTo(p: Page) { setPage(p); setMenuOpen(false) }

  // ---- derived metrics (computed, not hardcoded) ----
  const today = todayStr()
  const metrics = useMemo(() => ({
    todayAppts: state.bookings.filter((b) => b.date === today && b.status !== 'cancelled').length,
    receivedToday: state.tickets.filter((x) => x.receptionDate === today).length,
    pendingInsp: state.tickets.filter((x) => !x.inspectionComplete && x.stage !== 'Delivered').length,
    waitingApproval: state.tickets.filter((x) => x.stage === 'Waiting for Customer Approval').length,
    activeRepairs: state.tickets.filter((x) => x.stage === 'Repair in Progress' || x.stage === 'Quality Control').length,
    ready: state.tickets.filter((x) => x.stage === 'Ready for Collection').length,
  }), [state, today])

  // Log out is confirmed with an in-app modal, NOT window.confirm():
  // native confirm dialogs are suppressed in embedded/automated browsers,
  // so the old handler appeared to do nothing when clicked. The modal below
  // always renders and always works.
  function doLogout() {
    sessionStorage.removeItem('macintosh-reception-staff')
    sessionStorage.removeItem('macintosh-reception-user')
    setUser('')
    setAuthed(false)
    setPage('overview')
    setMenuOpen(false)
    setShowLogoutConfirm(false)
  }

  if (!authed) return (<><Login lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} accounts={state.accounts} onLogin={(u) => { sessionStorage.setItem('macintosh-reception-staff', '1'); sessionStorage.setItem('macintosh-reception-user', u); setUser(u); setAuthed(true) }} /><AssistantChat state={state} tr={tr} lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} /></>)

  const pendingCount = state.accounts.filter((a) => a.status === 'pending').length
  // Line icons only (inline SVG) — no emoji anywhere in the UI.
  const nav: { id: Page; label: string }[] = [
    { id: 'overview', label: tr('overview') }, { id: 'appointments', label: tr('appointments') },
    { id: 'tickets', label: tr('tickets') }, { id: 'inspection', label: tr('inspection') },
    { id: 'customers', label: tr('customers') }, { id: 'accounts', label: tr('accounts') },
    { id: 'reports', label: tr('reports') },
    { id: 'notifications', label: tr('notifications') }, { id: 'settings', label: tr('settings') },
  ]
  return (
    <div className="app" dir={dir}>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} />}
      <aside className={'sidebar' + (menuOpen ? ' open' : '')}>
        <div className="sidebar-logo"><img src={logo} alt="Macintosh" /></div>
        <div className="sidebar-user">
          <span className="avatar">{initials(user || 'M')}</span>
          <span className="who"><b>{user || 'Macintosh'}</b><span>{user === ADMIN_USERNAME ? tr('admin') : tr('staff')}</span></span>
          <span className="badge orange">{tr('demoBadge')}</span>
        </div>
        <nav>
          {nav.map((n) => <button key={n.id} className={'nav-btn' + (page === n.id ? ' active' : '')} onClick={() => goTo(n.id)}><span className="nav-ic"><NavIcon id={n.id} /></span>{n.label}{n.id === 'notifications' && unreadCount > 0 ? <span className="badge red">{unreadCount}</span> : null}{n.id === 'accounts' && pendingCount > 0 ? <span className="badge red">{pendingCount}</span> : null}</button>)}
        </nav>
        <div style={{ flex: 1 }} />
        <button className="nav-btn" onClick={() => setShowLogoutConfirm(true)}><span className="nav-ic"><LogoutIcon /></span>{tr('logOut')}</button>
      </aside>
      <main className="main">
        <header className="page-head">
          <button className="menu-btn" onClick={() => setMenuOpen(true)} aria-label={tr('menu')}><Ic name="menu" size={20} /></button>
          <div>
            <div className="row" style={{ alignItems: 'center', gap: 10 }}><Ic name={pageMeta.icon} size={22} /><h1 style={{ margin: 0 }}>{tr(pageMeta.title)}</h1></div>
            <p className="sub">{tr(pageMeta.sub)}</p>
          </div>
          <div className="row"><span className="badge orange">{tr('demoBadge')}</span><span className="small muted">{BRANCH.hours} · {tr('closedDays')}</span></div>
        </header>
        {page === 'overview' && <Overview metrics={metrics} state={state} tr={tr} go={(p) => setPage(p)} />}
        {page === 'appointments' && <Appointments state={state} update={update} tr={tr} lang={lang} onCheckIn={(ticketId) => { setSelectedTicketId(ticketId); setPage('inspection') }} />}
        {page === 'tickets' && <Tickets state={state} update={update} tr={tr} selectedId={selectedTicketId} setSelectedId={setSelectedTicketId} onOpenInspection={() => setPage('inspection')} onViewReport={(id) => { setShowReportFor(id); setPage('reports') }} />}
        {page === 'inspection' && <InspectionPage state={state} update={update} tr={tr} lang={lang} selectedId={selectedTicketId} setSelectedId={setSelectedTicketId} customerById={customerById} deviceById={deviceById} />}
        {page === 'customers' && <CustomersPage state={state} tr={tr} lang={lang} selectedId={selectedCustomerId} setSelectedId={setSelectedCustomerId} />}
        {page === 'accounts' && <AccountsPage state={state} update={update} tr={tr} focusAccountId={focusAccountId} />}
        {page === 'reports' && <ReportsPage state={state} tr={tr} lang={lang} showFor={showReportFor} setShowFor={setShowReportFor} />}
        {page === 'notifications' && <NotificationsPage state={state} update={update} tr={tr}
          onOpenTicket={(id) => { setSelectedTicketId(id); setPage('tickets') }}
          onOpenAccounts={(id) => { setPage('accounts'); setFocusAccountId(''); setTimeout(() => setFocusAccountId(id), 0) }}
          onOpenBooking={(id) => { const tk = state.tickets.find((x) => x.bookingId === id); if (tk) { setSelectedTicketId(tk.id); setPage('tickets') } else setPage('appointments') }} />}
        {page === 'settings' && <SettingsPage state={state} update={update} tr={tr} lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} />}
      </main>
      <AssistantChat state={state} tr={tr} lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} />
      {showLogoutConfirm && (
        <div className="modal-overlay" onClick={() => setShowLogoutConfirm(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px' }}>{tr('logOut')}</h3>
            <p className="small" style={{ margin: '0 0 18px' }}>{tr('confirmLogout')}</p>
            <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn ghost" onClick={() => setShowLogoutConfirm(false)}>{tr('cancel')}</button>
              <button className="btn danger" onClick={doLogout}>{tr('logOut')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Inline SVG line icons for the staff login fields (no emoji).
function UserIcon() { return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" /></svg>) }
// Line icon for a nav section (stroke only, no emoji).
function NavIcon({ id }: { id: Page }) {
  const p = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  switch (id) {
    case 'overview': return (<svg {...p} aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="8" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /></svg>)
    case 'appointments': return (<svg {...p} aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>)
    case 'tickets': return (<svg {...p} aria-hidden="true"><path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 6v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-6Z" /><path d="M13 5v2M13 11v2M13 17v2" /></svg>)
    case 'inspection': return (<svg {...p} aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>)
    case 'customers': return (<svg {...p} aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.3 2.9-5 6.5-5s6.5 1.7 6.5 5" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14.6c2.9.3 5.5 1.8 5.5 4.4" /></svg>)
    case 'accounts': return (<svg {...p} aria-hidden="true"><circle cx="8" cy="15" r="4.5" /><path d="m11.5 11.5 8-8M17 5l2.5 2.5M14.5 7.5 17 10" /></svg>)
    case 'reports': return (<svg {...p} aria-hidden="true"><path d="M6 2h9l5 5v15H6Z" /><path d="M14 2v6h6M9 12h6M9 16h6" /></svg>)
    case 'notifications': return (<svg {...p} aria-hidden="true"><path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /></svg>)
    case 'settings': return (<svg {...p} aria-hidden="true"><circle cx="12" cy="12" r="3.2" /><path d="M19 12a7 7 0 0 0-.15-1.4l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2.4-1.4L13.8 2h-3.6l-.35 2.6a7 7 0 0 0-2.4 1.4l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.8l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2.4 1.4l.35 2.6h3.6l.35-2.6a7 7 0 0 0 2.4-1.4l2.3 1 2-3.4-2-1.5c.1-.45.15-.92.15-1.4Z" /></svg>)
  }
}
function LogoutIcon() { return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></svg>) }
function SendIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg>) }
function LockIcon() { return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>) }
function EyeIcon() { return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>) }
function EyeOffIcon() { return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.6 5.1A9.8 9.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.9 3.9M6.6 6.6A16.6 16.6 0 0 0 2 12s3.5 7 10 7c1.5 0 2.8-.4 4-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>) }

// Lucide-style thin-line icons (no emoji anywhere in the dashboard).
type IconName = 'grid' | 'calendar' | 'ticket' | 'search' | 'users' | 'key' | 'file' | 'bell' | 'settings' | 'logout' | 'menu' | 'x' | 'wrench' | 'clock' | 'package' | 'check' | 'alert' | 'device' | 'send' | 'chevron' | 'shield' | 'activity' | 'user'
const ICON_PATHS: Record<IconName, React.ReactNode> = {
  grid: (<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>),
  calendar: (<><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M8 2v4M16 2v4M3 9h18" /></>),
  ticket: (<><path d="M3 9V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2.5 2.5 0 0 0 0 5v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2.5 2.5 0 0 0 0-5Z" /><path d="M13 5v2M13 11v2M13 17v2" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" /></>),
  users: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M17.5 15.4c2 .6 3.5 2.1 4 4.6" /></>),
  key: (<><circle cx="8" cy="15" r="4.5" /><path d="m11.5 11.5 8-8M16 6l2.5 2.5M13.5 8.5 16 11" /></>),
  file: (<><path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7Z" /><path d="M14 2v5h5M9 13h6M9 17h6" /></>),
  bell: (<><path d="M18 9a6 6 0 1 0-12 0c0 6-2.5 7-2.5 7h17S18 15 18 9" /><path d="M10 20a2.2 2.2 0 0 0 4 0" /></>),
  settings: (<><circle cx="12" cy="12" r="3.2" /><path d="M19 12a7 7 0 0 0-.14-1.4l2-1.55-2-3.46-2.35.95a7 7 0 0 0-2.42-1.4L13.7 2.6h-3.4l-.39 2.54a7 7 0 0 0-2.42 1.4l-2.35-.95-2 3.46 2 1.55A7 7 0 0 0 5 12c0 .48.05.94.14 1.4l-2 1.55 2 3.46 2.35-.95c.72.6 1.54 1.08 2.42 1.4l.39 2.54h3.4l.39-2.54a7 7 0 0 0 2.42-1.4l2.35.95 2-3.46-2-1.55c.09-.46.14-.92.14-1.4Z" /></>),
  logout: (<><path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3" /><path d="m16 17 5-5-5-5M21 12H9" /></>),
  menu: (<><path d="M4 6h16M4 12h16M4 18h16" /></>),
  x: (<><path d="M18 6 6 18M6 6l12 12" /></>),
  wrench: (<><path d="M14.7 6.3a4.5 4.5 0 0 0-6 5.6L3 17.6V21h3.4l5.7-5.7a4.5 4.5 0 0 0 5.6-6l-3 3-2.5-.5-.5-2.5 3-3Z" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>),
  package: (<><path d="m12 2 9 4.9v9.9L12 21.7 3 16.8V6.9Z" /><path d="M3 6.9 12 11.8l9-4.9M12 11.8v9.9" /></>),
  check: (<><circle cx="12" cy="12" r="9" /><path d="m8.5 12.2 2.4 2.4 4.6-5" /></>),
  alert: (<><circle cx="12" cy="12" r="9" /><path d="M12 7.5V13M12 16.5v.01" /></>),
  device: (<><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18.5h2" /></>),
  send: (<><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>),
  chevron: (<><path d="m9 6 6 6-6 6" /></>),
  shield: (<><path d="M12 2 4.5 5v6c0 4.6 3.2 8.4 7.5 10 4.3-1.6 7.5-5.4 7.5-10V5Z" /><path d="m9 11.5 2.2 2.2L15.5 9" /></>),
  activity: (<><path d="M3 12h4l3 8 4-16 3 8h4" /></>),
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" /></>),
}
function Ic({ name, size = 19 }: { name: IconName; size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICON_PATHS[name]}</svg>)
}
const PAGE_META: { id: Page; title: DictKey; sub: DictKey; icon: IconName }[] = [
  { id: 'overview', title: 'overview', sub: 'overviewSub', icon: 'grid' },
  { id: 'appointments', title: 'appointments', sub: 'appointmentsSub', icon: 'calendar' },
  { id: 'tickets', title: 'tickets', sub: 'ticketsSub', icon: 'ticket' },
  { id: 'inspection', title: 'inspection', sub: 'inspectionSub', icon: 'search' },
  { id: 'customers', title: 'customers', sub: 'customersSub', icon: 'users' },
  { id: 'accounts', title: 'accounts', sub: 'accountsSub', icon: 'key' },
  { id: 'reports', title: 'reports', sub: 'reportsSub', icon: 'file' },
  { id: 'notifications', title: 'notifications', sub: 'notificationsSub', icon: 'bell' },
  { id: 'settings', title: 'settings', sub: 'settingsSub', icon: 'settings' },
]

function Login({ lang, setLang, theme, setTheme, accounts, onLogin }: { lang: Lang; setLang: (l: Lang) => void; theme: Theme; setTheme: (x: Theme) => void; accounts: Account[]; onLogin: (u: string) => void }) {
  const [u, setU] = useState(''); const [pin, setPin] = useState(''); const [err, setErr] = useState('')
  const [showPin, setShowPin] = useState(false); const [loading, setLoading] = useState(false)
  const tr = (k: DictKey) => t(lang, k)
  useEffect(() => { document.documentElement.setAttribute('data-theme', theme) }, [theme])
  function tryLogin() {
    if (loading) return
    setLoading(true)
    // Owner admin (Mohamed Maged) ONLY: username "mohamedmaged" + password
    // "1922" (demo value set by Mohamed; a real backend replaces it). No
    // other employee may sign in with this account.
    // Approved STAFF sign in with their own username + PIN. Pending or
    // rejected staff CANNOT sign in until the owner admin approves them.
    // Customers never sign in here — this dashboard is staff only.
    // Staff registration lives in Admin → Accounts (inside the dashboard),
    // not on this login screen.
    setTimeout(() => {
      setLoading(false)
      const uClean = u.trim().toLowerCase()
      if (uClean === ADMIN_USERNAME && pin === ADMIN_PIN) { onLogin('Mohamed Maged'); return }
      const staff = accounts.find((a) => a.role === 'staff' && (a.username || '').toLowerCase() === uClean)
      if (staff) {
        if (staff.status === 'pending') { setErr(tr('pendingApprovalMsg')); return }
        if (staff.status === 'rejected') { setErr(tr('accountRejectedMsg')); return }
        if (pin.length >= 4 && (!staff.pin || pin === staff.pin)) { onLogin(staff.name); return }
      }
      setErr(tr('wrongAdmin'))
    }, 500)
  }
  const canSubmit = u.trim().length > 0 && pin.length >= 4 && !loading
  return (
    <div className="login-wrap" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <div className="card login-card">
        <div className="login-logo"><img src={theme === 'dark' ? '/assets/logo-dark.png' : '/assets/logo-light.png'} alt="Macintosh" /></div>
        <h1 className="login-title">{tr('employeeLogin')}</h1>
        <p className="login-desc">{tr('employeeLoginDesc')}</p>
        <form onSubmit={(e) => { e.preventDefault(); if (canSubmit) tryLogin() }}>
          <div className="login-field">
            <label htmlFor="login-username">{tr('username')}</label>
            <div className="login-input-wrap">
              <span className="field-icon"><UserIcon /></span>
              <input id="login-username" value={u} onChange={(e) => { setU(e.target.value); setErr('') }} placeholder={tr('usernamePlaceholder')} autoComplete="username" />
            </div>
          </div>
          <div className="login-field">
            <label htmlFor="login-pin">{tr('pin')}</label>
            <div className="login-input-wrap">
              <span className="field-icon"><LockIcon /></span>
              <input id="login-pin" className="has-toggle" type={showPin ? 'text' : 'password'} value={pin} onChange={(e) => { setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 6)); setErr('') }} inputMode="numeric" placeholder={tr('pinPlaceholder')} autoComplete="current-password" />
              <button type="button" className="pin-toggle" aria-label={showPin ? tr('hidePin') : tr('showPin')} onClick={() => setShowPin(!showPin)}>{showPin ? <EyeOffIcon /> : <EyeIcon />}</button>
            </div>
          </div>
          {err && <p className="login-error">{err}</p>}
          <button type="submit" className="login-btn" disabled={!canSubmit}>{loading ? '…' : tr('signIn')}</button>
        </form>
        <div className="login-controls">
          <div className="seg" role="group" aria-label="Language">
            <button type="button" className={lang === 'ar' ? 'active' : ''} onClick={() => setLang('ar')}>العربية</button>
            <button type="button" className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>English</button>
          </div>
          <div className="seg" role="group" aria-label="Theme">
            <button type="button" className={theme === 'light' ? 'active' : ''} onClick={() => setTheme('light')}>{tr('light')}</button>
            <button type="button" className={theme === 'dark' ? 'active' : ''} onClick={() => setTheme('dark')}>{tr('night')}</button>
          </div>
        </div>
        <div className="login-foot">
          <b>{tr('loginTagline')}</b>
          <span>{BRANCH.branch} — {BRANCH.address} · {BRANCH.hours}</span>
        </div>
      </div>
    </div>
  )
}

function Overview({ metrics, state, tr, go }: { metrics: Record<string, number>; state: AppState; tr: (k: DictKey) => string; go: (p: Page) => void }) {
  const stageBadge = (s: string) => s === 'Delivered' || s === 'Ready for Collection' ? 'badge green' : s === 'Waiting for Customer Approval' ? 'badge orange' : 'badge'
  const underRepair = state.tickets.filter((x) => ['Initial Inspection', 'Technical Diagnosis', 'Repair in Progress', 'Quality Control'].includes(x.stage)).length
  const pendingAppts = state.bookings.filter((b) => b.status === 'upcoming' && b.date >= todayStr()).length
  const completed = state.tickets.filter((x) => x.stage === 'Delivered').length
  const kpis: { label: string; n: number; icon: IconName; page: Page }[] = [
    { label: tr('totalTickets'), n: state.tickets.length, icon: 'ticket', page: 'tickets' },
    { label: tr('pendingAppts'), n: pendingAppts, icon: 'calendar', page: 'appointments' },
    { label: tr('devicesUnderRepair'), n: underRepair, icon: 'wrench', page: 'tickets' },
    { label: tr('waitingApproval'), n: metrics.waitingApproval, icon: 'alert', page: 'tickets' },
    { label: tr('readyCollection'), n: metrics.ready, icon: 'package', page: 'tickets' },
    { label: tr('completedRepairs'), n: completed, icon: 'check', page: 'tickets' },
  ]
  const stageCounts = STAGES.map((s) => ({ stage: s, n: state.tickets.filter((x) => x.stage === s).length }))
  const maxStage = Math.max(1, ...stageCounts.map((c) => c.n))
  const upcoming = [...state.bookings].filter((b) => b.status === 'upcoming').sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)).slice(0, 5)
  return (<div>
    <div className="grid kpis">{kpis.map((k) => <div key={k.label} className="card kpi hoverable" onClick={() => go(k.page)} style={{ cursor: 'pointer' }}><span className="kpi-ic"><Ic name={k.icon} size={21} /></span><div><b>{k.n}</b><span>{k.label}</span></div></div>)}</div>
    <div className="grid two-col">
      <div className="card"><div className="row-between"><h3>{tr('recentTickets')}</h3><button className="btn small ghost" onClick={() => go('tickets')}>{tr('tickets')}</button></div>
        <table><thead><tr><th>{tr('repairId')}</th><th>{tr('customerName')}</th><th>{tr('device')}</th><th>{tr('status')}</th></tr></thead><tbody>
          {state.tickets.slice(0, 6).map((x) => { const c = state.customers.find((y) => y.id === x.customerId); const d = state.devices.find((y) => y.id === x.deviceId); return <tr key={x.id}><td>{x.id}</td><td>{c?.name || '—'}</td><td>{d?.model || '—'}</td><td><span className={stageBadge(x.stage)}>{x.stage}</span></td></tr> })}
        </tbody></table></div>
      <div className="card"><div className="row-between"><h3>{tr('upcomingAppts')}</h3><button className="btn small ghost" onClick={() => go('appointments')}>{tr('appointments')}</button></div>
        {upcoming.length === 0 ? <p className="muted">{tr('noResults')}</p> : upcoming.map((b) => <div key={b.id} className="row-between" style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}><span><b>{b.id}</b> — {b.deviceLabel}<br /><span className="small muted">{b.date} · {b.time}</span></span><span className="badge">{b.status}</span></div>)}</div>
    </div>
    <div className="grid two-col">
      <div className="card"><div className="row-between"><h3>{tr('repairStatusOverview')}</h3></div>
        {stageCounts.map((c) => <div key={c.stage} className="stat-bar"><span className="stat-label">{c.stage}</span><span className="track"><span className="fill" style={{ width: `${Math.round((c.n / maxStage) * 100)}%` }} /></span><b>{c.n}</b></div>)}
      </div>
      <div className="card"><div className="row-between"><h3>{tr('recentActivity')}</h3><button className="btn small ghost" onClick={() => go('notifications')}>{tr('notifications')}</button></div>
        {state.notifications.slice(0, 6).map((n) => <div key={n.id} className="row-between" style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}><span><b>{n.title}</b><br /><span className="small muted">{n.body}</span></span><span className="small muted" style={{ whiteSpace: 'nowrap' }}>{n.at}</span></div>)}
        {state.notifications.length === 0 && <p className="muted">{tr('notificationsEmpty')}</p>}</div>
    </div>
  </div>)
}

// Shared in-app confirmation modal — same pattern as the Log Out modal.
// NEVER use window.confirm() anywhere: native confirm dialogs are suppressed
// in embedded/automated browsers, so the click appears to do nothing.
function ConfirmModal({ title, message, confirmLabel, cancelLabel, danger, onCancel, onConfirm }: { title: string; message: string; confirmLabel: string; cancelLabel: string; danger?: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 8px' }}>{title}</h3>
        <p className="small" style={{ margin: '0 0 18px' }}>{message}</p>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 10 }}>
          <button className="btn ghost" onClick={onCancel}>{cancelLabel}</button>
          <button className={danger ? 'btn danger' : 'btn'} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  )
}

function Appointments({ state, update, tr, lang, onCheckIn }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; tr: (k: DictKey) => string; lang: Lang; onCheckIn: (id: string) => void }) {
  const [q, setQ] = useState(''); const [date, setDate] = useState(''); const [status, setStatus] = useState('all')
  const [showWalkIn, setShowWalkIn] = useState(false)
  const [wiName, setWiName] = useState(''); const [wiPhone, setWiPhone] = useState(''); const [wiDevice, setWiDevice] = useState('iPhone 15 Pro'); const [wiIssue, setWiIssue] = useState('')
  const [resched, setResched] = useState<{ id: string; date: string; time: string } | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)
  const filtered = state.bookings.filter((b) => {
    const c = state.customers.find((x) => x.id === b.customerId)
    const hay = `${b.id} ${b.deviceLabel} ${b.issue} ${c?.name || ''}`.toLowerCase()
    return (!q || hay.includes(q.toLowerCase())) && (!date || b.date === date) && (status === 'all' || b.status === status)
  })
  function checkIn(b: Booking) {
    const ticketId = 'MC-' + b.id.replace('BK-', '')
    update((s) => {
      if (s.tickets.some((x) => x.id === ticketId)) return s
      const dev = s.devices.find((d) => d.id === b.deviceId)
      s.bookings = s.bookings.map((x) => x.id === b.id ? { ...x, status: 'active' } : x)
      s.tickets.push({ id: ticketId, bookingId: b.id, customerId: b.customerId, deviceId: b.deviceId, stage: 'Device Received', statusLabel: 'Device Received', technician: '', inspectionType: '', reportedIssue: b.issue, receptionDate: todayStr(), receptionNotes: '', initialCondition: '', inspectionScope: '', checklist: [], photos: [], internals: { toolName: '', batteryHealthPct: '', cycleCount: '', maxCapacity: '', heatingOrDrain: '', storageTotal: '', storageUsed: '', storageFree: '', ram: '', systemHealth: '' }, diagnosis: { confirmedFault: '', notes: '', recommendedRepair: '', estimatedCost: '', estimatedTime: '', requiredParts: '', genuinePrice: '', copyPrice: '', partChoice: '' }, notes: '', communication: [], timeline: [{ id: uid('t'), at: todayStr() + ' ' + b.time, stage: 'Device Received', note: 'Device received at branch', by: 'Reception' }], inspectionComplete: false, inspectionAcknowledgedUntested: false, selfCheck: [], demo: true })
      void dev; return s
    })
    alert(tr('checkInDone')); onCheckIn(ticketId)
  }
  function createWalkIn() {
    if (!wiName.trim() || !wiIssue.trim()) return
    const custId = uid('cu'); const devId = uid('dv'); const bkId = 'BK-' + Math.floor(10000 + Math.random() * 89999); const tkId = 'MC-' + bkId.replace('BK-', '')
    const cat: Category = wiDevice.includes('MacBook') ? 'MacBook' : wiDevice.includes('iPad') ? 'iPad' : wiDevice.includes('Watch') ? 'Apple Watch' : wiDevice.includes('iMac') ? 'iMac' : 'iPhone'
    update((s) => {
      s.customers.push({ id: custId, name: wiName.trim(), email: '', phone: wiPhone, whatsapp: wiPhone, demo: true })
      s.devices.push({ id: devId, customerId: custId, category: cat, model: wiDevice, serial: '', demo: true })
      s.bookings.push({ id: bkId, customerId: custId, deviceId: devId, deviceLabel: wiDevice, issue: wiIssue, date: todayStr(), time: 'Now', status: 'active', demo: true })
      s.tickets.push({ id: tkId, bookingId: bkId, customerId: custId, deviceId: devId, stage: 'Device Received', statusLabel: 'Device Received', technician: '', inspectionType: '', reportedIssue: wiIssue, receptionDate: todayStr(), receptionNotes: 'Walk-in', initialCondition: '', inspectionScope: '', checklist: [], photos: [], internals: { toolName: '', batteryHealthPct: '', cycleCount: '', maxCapacity: '', heatingOrDrain: '', storageTotal: '', storageUsed: '', storageFree: '', ram: '', systemHealth: '' }, diagnosis: { confirmedFault: '', notes: '', recommendedRepair: '', estimatedCost: '', estimatedTime: '', requiredParts: '', genuinePrice: '', copyPrice: '', partChoice: '' }, notes: '', communication: [], timeline: [{ id: uid('t'), at: todayStr(), stage: 'Device Received', note: 'Walk-in device received', by: 'Reception' }], inspectionComplete: false, inspectionAcknowledgedUntested: false, selfCheck: [], demo: true })
      return s
    })
    setShowWalkIn(false); alert(tr('walkInDone')); onCheckIn(tkId)
  }
  return (<div>
    <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button className="btn" onClick={() => setShowWalkIn(!showWalkIn)}>+ {tr('walkIn')}</button></div>
    <p className="muted small">{tr('hours')} · {tr('closedDays')} · {tr('inspectionFee')}: {state.inspectionFee} — {ACCEPTED_PAYMENTS.join(' / ')}</p>
    <div className="row mb">{[
      { label: tr('upcoming'), n: state.bookings.filter((b) => b.status === 'upcoming').length },
      { label: tr('active'), n: state.bookings.filter((b) => b.status === 'active').length },
      { label: tr('completed'), n: state.bookings.filter((b) => b.status === 'completed').length },
      { label: tr('cancelled'), n: state.bookings.filter((b) => b.status === 'cancelled').length },
    ].map((s) => <span key={s.label} className="card" style={{ padding: '8px 14px', display: 'flex', gap: 8, alignItems: 'baseline' }}><b>{s.n}</b><span className="small muted">{s.label}</span></span>)}</div>
    {showWalkIn && <div className="card mb"><h3>{tr('walkIn')}</h3><div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
      <label className="small">{tr('customerName')}<input value={wiName} onChange={(e) => setWiName(e.target.value)} /></label>
      <label className="small">WhatsApp / {tr('customerName')} phone<input value={wiPhone} onChange={(e) => setWiPhone(e.target.value)} placeholder="+20 …" /></label>
      <label className="small">{tr('device')}<input value={wiDevice} onChange={(e) => setWiDevice(e.target.value)} /></label>
      <label className="small">{tr('issue')}<input value={wiIssue} onChange={(e) => setWiIssue(e.target.value)} /></label>
    </div><button className="btn mt" onClick={createWalkIn}>{tr('create')}</button></div>}
    <div className="row mb"><input style={{ maxWidth: 280 }} placeholder={tr('search')} value={q} onChange={(e) => setQ(e.target.value)} /><input type="date" style={{ maxWidth: 180 }} value={date} onChange={(e) => setDate(e.target.value)} /><select style={{ maxWidth: 180 }} value={status} onChange={(e) => setStatus(e.target.value)}><option value="all">{tr('filterStatus')}</option><option value="upcoming">{tr('upcoming')}</option><option value="active">{tr('active')}</option><option value="completed">{tr('completed')}</option><option value="cancelled">{tr('cancelled')}</option></select></div>
    {/* Calendar-ish date strip: next 14 days, count per day, click to filter */}
    <div className="row mb">{Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); const ds = d.toISOString().slice(0, 10); const n = state.bookings.filter((b) => b.date === ds && b.status !== 'cancelled').length; const closed = !isBookingDay(ds); return <button key={ds} className="btn small ghost" disabled={closed} title={closed ? tr('closedDays') : ds} style={date === ds ? { borderColor: 'var(--orange)', fontWeight: 700 } : undefined} onClick={() => setDate(date === ds ? '' : ds)}>{d.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}<br /><span className="small muted">{closed ? (lang === 'ar' ? 'مغلق' : 'Closed') : `${n} ${tr('appointments').toLowerCase()}`}</span></button> })}</div>
    <div className="card"><table><thead><tr><th>{tr('booking')}</th><th>{tr('customerName')}</th><th>{tr('device')}</th><th>{tr('issue')}</th><th>{tr('date')}</th><th>{tr('status')}</th><th></th></tr></thead><tbody>
      {filtered.map((b) => { const c = state.customers.find((x) => x.id === b.customerId); return <tr key={b.id}><td>{b.id}</td><td>{c?.name || '—'}</td><td>{b.deviceLabel}</td><td>{b.issue}</td><td>{b.date}<br /><span className="muted small">{b.time}</span></td><td><span className="badge">{tr(b.status as DictKey)}</span></td><td><div className="row">
        {b.status !== 'cancelled' && b.status !== 'completed' && <><button className="btn small ghost" onClick={() => update((s) => { s.bookings = s.bookings.map((x) => x.id === b.id ? { ...x, status: 'active' } : x); return s })}>{tr('confirm')}</button>
        <button className="btn small ghost" onClick={() => setResched({ id: b.id, date: b.date, time: b.time })}>{tr('reschedule')}</button>
        <button className="btn small ghost" onClick={() => setCancelId(b.id)}>{tr('cancel')}</button>
        <button className="btn small" onClick={() => checkIn(b)}>{tr('checkIn')}</button></>}
      </div></td></tr> })}
    </tbody></table>{filtered.length === 0 && <p className="muted">{tr('noResults')}</p>}</div>
    {resched && <div className="card mt"><h3>{tr('reschedule')} — {resched.id}</h3><div className="row"><input type="date" style={{ maxWidth: 200 }} value={resched.date} onChange={(e) => setResched({ ...resched, date: e.target.value })} /><input style={{ maxWidth: 160 }} value={resched.time} onChange={(e) => setResched({ ...resched, time: e.target.value })} placeholder="11:00 AM" /></div>
      {!isBookingDay(resched.date) && <p className="small" style={{ color: 'var(--error)' }}>{tr('newBookingClosed')}</p>}
      {isBookingDay(resched.date) && !isBookingTime(resched.time) && <p className="small" style={{ color: 'var(--error)' }}>{tr('hours')} — 10 AM–8 PM only.</p>}
      <button className="btn mt" disabled={!isBookingDay(resched.date) || !isBookingTime(resched.time)} onClick={() => { update((s) => { s.bookings = s.bookings.map((x) => x.id === resched.id ? { ...x, date: resched.date, time: resched.time } : x); return s }); setResched(null) }}>{tr('save')}</button></div>}
    {cancelId && <ConfirmModal title={tr('cancel')} message={tr('confirmCancel')} confirmLabel={tr('cancel')} cancelLabel={tr('back')} danger onCancel={() => setCancelId(null)} onConfirm={() => { const id = cancelId; setCancelId(null); update((s) => { s.bookings = s.bookings.map((x) => x.id === id ? { ...x, status: 'cancelled' } : x); return s }) }} />}
  </div>)
}

function Tickets({ state, update, tr, selectedId, setSelectedId, onOpenInspection, onViewReport }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; tr: (k: DictKey) => string; selectedId: string; setSelectedId: (id: string) => void; onOpenInspection: () => void; onViewReport: (id: string) => void }) {
  const [q, setQ] = useState('')
  const ticket = state.tickets.find((x) => x.id === selectedId)
  const filtered = state.tickets.filter((x) => `${x.id} ${x.reportedIssue} ${x.stage}`.toLowerCase().includes(q.toLowerCase()))
  return (<div>
    <input style={{ maxWidth: 320 }} placeholder={tr('search')} value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="grid mt" style={{ gridTemplateColumns: '340px 1fr' }}>
      <div className="card">{filtered.map((x) => <button key={x.id} onClick={() => setSelectedId(x.id)} className="nav-btn" style={{ borderInlineStartColor: x.id === selectedId ? 'var(--orange)' : 'transparent' }}><span><b>{x.id}</b><br /><span className="small muted">{x.reportedIssue} · {x.stage}</span></span></button>)}</div>
      <div>{!ticket ? <div className="card"><p className="muted">{tr('selectTicket')}</p></div> : <TicketDetail ticket={ticket} state={state} update={update} tr={tr} onOpenInspection={onOpenInspection} onViewReport={onViewReport} />}</div>
    </div>
  </div>)
}

function TicketDetail({ ticket, state, update, tr, onOpenInspection, onViewReport }: { ticket: Ticket; state: AppState; update: (fn: (s: AppState) => AppState) => void; tr: (k: DictKey) => string; onOpenInspection: () => void; onViewReport: (id: string) => void }) {
  const c = state.customers.find((x) => x.id === ticket.customerId)
  const d = state.devices.find((x) => x.id === ticket.deviceId)
  const setTicket = (patch: Partial<Ticket>) => update((s) => { const i = s.tickets.findIndex((x) => x.id === ticket.id); if (i >= 0) s.tickets[i] = { ...s.tickets[i], ...patch }; return s })
  const w = ticket.stage === 'Delivered' ? warrantyFor(ticket.diagnosis.partChoice, deliveryDateOf(ticket)) : null
  return (<div className="card">
    <div className="row-between"><h2>{ticket.id} — {ticket.stage}</h2><div className="row"><button className="btn small" onClick={onOpenInspection}>{tr('openInspection')}</button><button className="btn small ghost" onClick={() => onViewReport(ticket.id)}>{tr('viewReport')}</button></div></div>
    <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
      <div><h3>{tr('customerInfo')}</h3><p>{c?.name}<br /><span className="muted small">{c?.email}<br />{c?.phone}</span></p>
        <h3>{tr('deviceInfo')}</h3><p>{d?.model}<br /><span className="muted small">{tr('serial')}: </span><input value={d?.serial || ''} onChange={(e) => update((s) => { const dev = s.devices.find((x) => x.id === ticket.deviceId); if (dev) dev.serial = e.target.value; return s })} placeholder="Serial / IMEI — manual entry" /></p>
        <p className="small muted">{tr('model')}: {d?.model} · {d?.category} {d?.year ? `· ${d.year}` : ''}</p></div>
      <div><h3>{tr('bookingInfo')}</h3><p>{tr('booking')}: {ticket.bookingId}<br />{tr('receptionDate')}: {ticket.receptionDate}<br />{tr('inspectionType')}: {ticket.inspectionType || '—'}<br />{tr('inspectionScope')}: {ticket.inspectionScope || '—'}</p>
        <h3>{tr('warranty')}</h3>{w ? <p><span className="badge green">{w.label}</span> <span className="badge">{w.status === 'Active' ? tr('warrantyActive') : tr('warrantyExpired')}</span><br /><span className="small muted">{w.start} → {w.end}</span></p> : <p className="small muted">{tr('warrantyStarts')}</p>}
        <p className="small">{tr('inspectionFee')}: {state.inspectionFee} · {ACCEPTED_PAYMENTS.join(' / ')}</p></div>
    </div>
    <h3>{tr('customerReportedIssue')}</h3><p>{ticket.reportedIssue}</p>
    <h3>{tr('initialCondition')}</h3><textarea value={ticket.initialCondition} onChange={(e) => setTicket({ initialCondition: e.target.value })} rows={2} />
    <h3>{tr('receptionNotes')}</h3><textarea value={ticket.receptionNotes} onChange={(e) => setTicket({ receptionNotes: e.target.value })} rows={2} />
    <h3>{tr('inspectionResults')}</h3>{ticket.checklist.length === 0 ? <p className="muted small">{tr('noResults')}</p> : <ul>{ticket.checklist.map((r) => <li key={r.itemId}>{r.itemId}: <b>{r.result || tr('notTested')}</b> {r.note ? `— ${r.note}` : ''}</li>)}</ul>}
    <h3>{tr('diagnosis')}</h3><p>{ticket.diagnosis.confirmedFault || '—'} · {ticket.diagnosis.recommendedRepair || '—'} · {ticket.diagnosis.estimatedCost || ticket.diagnosis.genuinePrice || '—'}</p>
    <div className="row"><label className="small" style={{ flex: 1 }}>{tr('technician')}<input value={ticket.technician} onChange={(e) => setTicket({ technician: e.target.value })} placeholder="Omar Mahmoud / Mohamed Essam" /></label>
      <label className="small" style={{ flex: 1 }}>{tr('updateStage')}<select value={ticket.stage} onChange={(e) => { const stage = e.target.value as Stage; setTicket({ stage, statusLabel: stage, timeline: [...ticket.timeline, { id: uid('t'), at: new Date().toISOString().slice(0, 16).replace('T', ' '), stage, note: 'Stage updated by reception', by: 'Reception' }] }) }}>{STAGES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label></div>
    <h3>{tr('notes')}</h3><textarea value={ticket.notes} onChange={(e) => setTicket({ notes: e.target.value })} rows={2} />
    <h3>{tr('communication')}</h3>{ticket.communication.length === 0 ? <p className="muted small">{tr('noResults')}</p> : ticket.communication.map((m, i) => <p key={i} className="small">{m.at} · {m.channel} — {m.text}</p>)}
    <h3>{tr('timeline')}</h3><ol>{ticket.timeline.map((ev) => <li key={ev.id} className="small">{ev.at} — <b>{ev.stage}</b> · {ev.note} ({ev.by})</li>)}</ol>
    {ticket.selfCheck.length > 0 && <><h3>{tr('selfCheck')} <span className="badge">{tr('method')}</span></h3><p className="small muted">{tr('selfCheckNote')}</p><table><thead><tr><th>{tr('issue')}</th><th>{tr('status')}</th><th>{tr('method')}</th><th>{tr('source')}</th></tr></thead><tbody>{ticket.selfCheck.map((s, i) => <tr key={i}><td>{s.label}</td><td>{s.result}</td><td>{s.method === 'auto' ? tr('auto') : tr('manual')}</td><td>{s.source}</td></tr>)}</tbody></table></>}
  </div>)
}

function InspectionPage({ state, update, tr, lang, selectedId, setSelectedId, customerById, deviceById }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; tr: (k: DictKey) => string; lang: Lang; selectedId: string; setSelectedId: (id: string) => void; customerById: (id: string) => Customer | undefined; deviceById: (id: string) => Device | undefined }) {
  const ticket = state.tickets.find((x) => x.id === selectedId)
  const [filter, setFilter] = useState('')
  const [ack, setAck] = useState(false)
  const [showReview, setShowReview] = useState(false)
  const [customLabel, setCustomLabel] = useState('')
  const [waEdit, setWaEdit] = useState(false)
  const [waNumber, setWaNumber] = useState('')
  const [specificCats, setSpecificCats] = useState<string[]>([])
  const fileRef = useRef<HTMLInputElement>(null)
  if (!ticket) return <div className="card"><p>{tr('selectTicketForInspection')}</p><div className="row">{state.tickets.map((x) => <button key={x.id} className="btn small ghost" onClick={() => setSelectedId(x.id)}>{x.id}</button>)}</div></div>
  const c = customerById(ticket.customerId); const d = deviceById(ticket.deviceId)
  const category: Category = (d?.category as Category) || 'iPhone'
  const sections = getChecklist(category, d?.model || '')
  const mode: 'full' | 'specific' = ticket.inspectionType === 'specific' ? 'specific' : 'full'
  const visibleSections = mode === 'full' ? sections : sections.filter((s) => specificCats.includes(s.id))
  const allIds = allItemIds(category, d?.model || '')
  const getResult = (id: string): Result => (ticket.checklist.find((r) => r.itemId === id)?.result as Result) || ''
  const setResult = (id: string, result: Result, note?: string) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (!tk) return s; const i = tk.checklist.findIndex((r) => r.itemId === id); if (i >= 0) tk.checklist[i] = { ...tk.checklist[i], result, note: note ?? tk.checklist[i].note }; else tk.checklist.push({ itemId: id, result, note: note ?? '' }); return s })
  const counts = { total: allIds.length, pass: 0, fail: 0, damaged: 0, notWorking: 0, notTested: 0, notApplicable: 0 } as Record<string, number>
  allIds.forEach((id) => { const r = getResult(id); if (!r) counts.notTested++; else if (r === 'not-working') counts.notWorking++; else if (r === 'not-tested') counts.notTested++; else if (r === 'not-applicable') counts.notApplicable++; else counts[r]++ })
  const done = allIds.filter((id) => getResult(id) !== '').length
  const progress = allIds.length ? Math.round((done / allIds.length) * 100) : 0
  const untested = allIds.filter((id) => getResult(id) === '' || getResult(id) === 'not-tested')
  const failed = allIds.filter((id) => ['fail', 'damaged', 'not-working'].includes(getResult(id)))
  const locked = ticket.inspectionComplete
  const msg = `Hello ${c?.name || ''}, Your device has been received by Macintosh and the initial inspection has been completed. Please find your Initial Device Inspection Report attached. Repair ID: ${ticket.id}. Branch: Dokki — 73 Zahraa Street. Inspection fee: ${state.inspectionFee}.`
  const waUrl = `https://wa.me/${waDigits(c?.whatsapp || c?.phone || '')}?text=${encodeURIComponent(msg)}`
  const delivery = state.whatsapp.find((w) => w.ticketId === ticket.id)

  function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; if (!f) return
    const reader = new FileReader(); reader.onload = () => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk && typeof reader.result === 'string') tk.photos.push(reader.result); return s }); reader.readAsDataURL(f)
  }
  function saveDiagnosis() {
    update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) { tk.stage = 'Waiting for Customer Approval'; tk.statusLabel = 'Waiting for Customer Approval'; tk.timeline.push({ id: uid('t'), at: new Date().toISOString().slice(0, 16).replace('T', ' '), stage: 'Waiting for Customer Approval', note: 'Diagnosis saved', by: tk.technician || 'Reception' }) } return s })
  }
  return (<div>
    <div className="row-between"><span className="badge orange">{ticket.id} — {ticket.stage}</span>
      <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} style={{ maxWidth: 200 }}>{state.tickets.map((x) => <option key={x.id} value={x.id}>{x.id} — {x.stage}</option>)}</select></div>
    {locked && <p className="badge green">{tr('inspectionLocked')}</p>}
    <div className="cols3 mt">
      {/* LEFT */}
      <div className="card">
        <h3>{tr('customerInfo')}</h3><p><b>{c?.name}</b><br /><span className="small muted">{c?.phone}<br />{c?.email}</span></p>
        <p><b>{tr('repairId')}:</b> {ticket.id}<br /><b>{tr('model')}:</b> {d?.model}<br /><b>{tr('serial')}:</b> {d?.serial || '—'}<br /><b>{tr('receptionDate')}:</b> {ticket.receptionDate}</p>
        <label className="small">{tr('inspectionType')}<select value={ticket.inspectionType || 'full'} disabled={locked} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) { tk.inspectionType = e.target.value as 'full' | 'specific'; tk.inspectionScope = e.target.value === 'full' ? 'Full Device Inspection' : 'Specific Inspection' } return s })}><option value="full">{tr('fullInspection')}</option><option value="specific">{tr('specificInspection')}</option></select></label>
        {mode === 'specific' && <div className="mt"><p className="small">{tr('selectCategories')}</p>{sections.map((s) => <label key={s.id} className="small" style={{ display: 'block' }}><input type="checkbox" checked={specificCats.includes(s.id)} onChange={(e) => setSpecificCats(e.target.checked ? [...specificCats, s.id] : specificCats.filter((x) => x !== s.id))} /> {lang === 'ar' ? s.ar : s.en}</label>)}</div>}
        <h3 className="mt">{tr('customerReportedIssue')}</h3><p className="small">{ticket.reportedIssue}</p>
        <h3>{tr('internals')}</h3><p className="small muted">{tr('internalsNote')}</p>
        <label className="small">{tr('diagnosticTool')}<select value={ticket.internals.toolName} disabled={locked} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.internals.toolName = e.target.value; return s })}><option value="">—</option>{DIAG_TOOLS.map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
        <div className="grid mt" style={{ gridTemplateColumns: '1fr 1fr' }}>
          {([['batteryHealthPct', tr('batteryHealth')], ['cycleCount', tr('cycleCount')], ['maxCapacity', tr('maxCapacity')], ['storageTotal', tr('storageTotal')], ['storageUsed', tr('storageUsed')], ['storageFree', tr('storageFree')], ['ram', tr('ram')]] as const).map(([k, label]) => <label key={k} className="small">{label}<input value={(ticket.internals as any)[k]} disabled={locked} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) (tk.internals as any)[k] = e.target.value; return s })} /></label>)}
        </div>
        <label className="small mt" style={{ display: 'block' }}>{tr('heatingDrain')}<input value={ticket.internals.heatingOrDrain} disabled={locked} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.internals.heatingOrDrain = e.target.value; return s })} /></label>
        <label className="small mt" style={{ display: 'block' }}>{tr('systemHealth')}<input value={ticket.internals.systemHealth} disabled={locked} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.internals.systemHealth = e.target.value; return s })} /></label>
        <p className="small muted mt">{tr('diagnosticTool')}: {ticket.internals.toolName || '—'}</p>
      </div>
      {/* CENTRE */}
      <div className="card">
        <div className="row-between"><h3>{tr('inspection')} — {d?.model}</h3><span className="badge">{tr('progress')}: {progress}% ({done}/{allIds.length})</span></div>
        <p className="small muted">{tr('passed')}: {counts.pass} · {tr('failed')}: {counts.fail} · {tr('damaged')}: {counts.damaged} · {tr('notWorking')}: {counts.notWorking} · {tr('notTested')}: {counts.notTested} · {tr('notApplicable')}: {counts.notApplicable}</p>
        <div className="row mb"><select style={{ maxWidth: 200 }} value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">{tr('filterByStatus')} — {tr('all')}</option>{RESULT_KEYS.map((r) => <option key={r} value={r}>{tr(r as DictKey)}</option>)}<option value="untested">{tr('notTested')}</option></select>
          <button className="btn small ghost" onClick={() => alert(tr('draftSaved'))}>{tr('saveDraft')}</button>
          {!locked && <button className="btn small" onClick={() => setShowReview(true)}>{tr('completeReview')}</button>}
          {ticket.inspectionComplete === false && <span className="badge amber">{tr('resume')}</span>}</div>
        {visibleSections.map((sec) => {
          const items = sec.items.filter((it) => !filter || (filter === 'untested' ? getResult(it.id) === '' : getResult(it.id) === filter))
          if (items.length === 0) return null
          const secDone = sec.items.filter((it) => getResult(it.id) !== '').length
          return <div key={sec.id} className="mb"><h4>{lang === 'ar' ? sec.ar : sec.en} <span className="muted small">— {secDone}/{sec.items.length} · {Math.round((secDone / sec.items.length) * 100)}% {tr('sectionComplete')}</span></h4>
            {items.map((it) => <div key={it.id} style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
              <div className="row-between"><b className="small">{lang === 'ar' ? it.ar : it.en}</b><span className="badge">{getResult(it.id) ? tr(getResult(it.id) as DictKey) : tr('notTested')}</span></div>
              <div className="result-btns mt"><button disabled={locked} className={getResult(it.id) === 'pass' ? 'on-pass' : ''} onClick={() => setResult(it.id, 'pass')}>{tr('pass')}</button><button disabled={locked} className={getResult(it.id) === 'fail' ? 'on-fail' : ''} onClick={() => setResult(it.id, 'fail')}>{tr('fail')}</button><button disabled={locked} className={getResult(it.id) === 'damaged' ? 'on-damaged' : ''} onClick={() => setResult(it.id, 'damaged')}>{tr('damaged')}</button><button disabled={locked} className={getResult(it.id) === 'not-working' ? 'on-not-working' : ''} onClick={() => setResult(it.id, 'not-working')}>{tr('notWorking')}</button><button disabled={locked} className={getResult(it.id) === 'not-tested' ? 'on-not-tested' : ''} onClick={() => setResult(it.id, 'not-tested')}>{tr('notTested')}</button><button disabled={locked} className={getResult(it.id) === 'not-applicable' ? 'on-not-applicable' : ''} onClick={() => setResult(it.id, 'not-applicable')}>{tr('notApplicable')}</button></div>
              <input className="mt" placeholder={tr('notes')} value={ticket.checklist.find((r) => r.itemId === it.id)?.note || ''} disabled={locked} onChange={(e) => setResult(it.id, getResult(it.id), e.target.value)} />
            </div>)}
          </div>
        })}
        {mode === 'specific' && <div className="mt"><h4>{tr('addCustomItem')}</h4><div className="row"><input value={customLabel} onChange={(e) => setCustomLabel(e.target.value)} placeholder={tr('customItemLabel')} /><button className="btn small" disabled={!customLabel.trim() || locked} onClick={() => { const id = 'custom:' + customLabel.trim(); setResult(id, 'not-tested'); setCustomLabel('') }}>{tr('add')}</button></div>
          {ticket.checklist.filter((r) => r.itemId.startsWith('custom:')).map((r) => <p key={r.itemId} className="small">{r.itemId.replace('custom:', '')} — {r.result || tr('notTested')} <button className="btn small ghost" onClick={() => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.checklist = tk.checklist.filter((x) => x.itemId !== r.itemId); return s })}>{tr('remove')}</button></p>)}</div>}
        {showReview && !locked && <div className="card mt" style={{ borderColor: 'var(--warning)' }}><h3>{tr('completeReview')}</h3>
          <p><b>{tr('failed')} / {tr('damaged')} / {tr('notWorking')}:</b> {failed.length ? failed.join(', ') : '—'}</p>
          <p><b>{tr('notTested')}:</b> {untested.length ? untested.join(', ') : '—'}</p>
          {untested.length > 0 && <><p className="small" style={{ color: 'var(--error)' }}>{tr('untestedWarning')}</p><label className="small"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> {tr('acknowledgeUntested')}</label></>}
          <div className="row mt"><button className="btn" disabled={untested.length > 0 && !ack} onClick={() => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) { tk.inspectionComplete = true; tk.inspectionAcknowledgedUntested = ack || untested.length === 0; tk.stage = 'Technical Diagnosis'; tk.statusLabel = 'Technical Diagnosis'; tk.timeline.push({ id: uid('t'), at: new Date().toISOString().slice(0, 16).replace('T', ' '), stage: 'Technical Diagnosis', note: 'Inspection completed', by: 'Reception' }) } return s })}>{tr('markComplete')}</button><button className="btn ghost" onClick={() => setShowReview(false)}>{tr('back')}</button></div></div>}
        {/* Diagnosis */}
        <div className="mt"><h3>{tr('diagnosis')}</h3>
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <label className="small">{tr('confirmedFault')}<input value={ticket.diagnosis.confirmedFault} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.confirmedFault = e.target.value; return s })} /></label>
            <label className="small">{tr('recommendedRepair')}<input value={ticket.diagnosis.recommendedRepair} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.recommendedRepair = e.target.value; return s })} /></label>
            <label className="small">{tr('estimatedCost')}<input value={ticket.diagnosis.estimatedCost} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.estimatedCost = e.target.value; return s })} /></label>
            <label className="small">{tr('estimatedTime')}<input value={ticket.diagnosis.estimatedTime} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.estimatedTime = e.target.value; return s })} /></label>
            <label className="small">{tr('genuinePrice')}<input value={ticket.diagnosis.genuinePrice} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.genuinePrice = e.target.value; return s })} /></label>
            <label className="small">{tr('copyPrice')}<input value={ticket.diagnosis.copyPrice} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.copyPrice = e.target.value; return s })} /></label>
          </div>
          <label className="small mt" style={{ display: 'block' }}>{tr('diagnosisNotes')}<textarea value={ticket.diagnosis.notes} rows={2} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.notes = e.target.value; return s })} /></label>
          <label className="small mt" style={{ display: 'block' }}>{tr('requiredParts')}<input value={ticket.diagnosis.requiredParts} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.requiredParts = e.target.value; return s })} /></label>
          <label className="small mt" style={{ display: 'block' }}>{tr('partChoice')}<select value={ticket.diagnosis.partChoice || ''} onChange={(e) => update((s) => { const tk = s.tickets.find((x) => x.id === ticket.id); if (tk) tk.diagnosis.partChoice = e.target.value as 'genuine' | 'copy' | ''; return s })}><option value="">—</option><option value="genuine">{tr('genuine')}</option><option value="copy">{tr('copy')}</option></select></label>
          <p className="small muted">{tr('warrantyGenuine')} · {tr('warrantyCopy')} — {tr('warrantyStarts')}</p>
          <button className="btn mt" onClick={saveDiagnosis}>{tr('saveDiagnosis')}</button>
          <p className="small muted">Demo proposal prices kept from the existing app — iPhone display EGP 12,400 · MacBook battery EGP 8,900 · iPad USB-C EGP 3,750. Do not invent new prices.</p>
        </div>
      </div>
      {/* RIGHT */}
      <div className="card">
        <h3>{tr('report')}</h3><p className="small muted">{tr('reportFromData')}</p>
        <p className="small">{tr('summaryCounts')}: {tr('total')} {counts.total} · {tr('passed')} {counts.pass} · {tr('failed')} {counts.fail} · {tr('damaged')} {counts.damaged} · {tr('notWorking')} {counts.notWorking} · {tr('notTested')} {counts.notTested} · {tr('notApplicable')} {counts.notApplicable}</p>
        <h3>{tr('photos')}</h3>
        <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={onPhoto} />
        <button className="btn small ghost" onClick={() => fileRef.current?.click()}>{tr('attachPhoto')}</button>
        <div className="row mt">{ticket.photos.map((p, i) => <img key={i} src={p} alt={`photo ${i + 1}`} style={{ width: 90, height: 90, objectFit: 'cover', borderRadius: 8 }} />)}{ticket.photos.length === 0 && <span className="muted small">{tr('noResults')}</span>}</div>
        <h3 className="mt">{tr('whatsapp')}</h3>
        <p className="small"><b>{tr('whatsappNumber')}:</b> {c?.whatsapp || c?.phone || '—'} {delivery && <span className="badge">{delivery.status}</span>}</p>
        {waEdit ? <div className="row"><input value={waNumber} onChange={(e) => setWaNumber(e.target.value)} placeholder="+20 …" style={{ maxWidth: 200 }} /><button className="btn small" onClick={() => { update((s) => { const cu = s.customers.find((x) => x.id === ticket.customerId); if (cu && waNumber.trim()) cu.whatsapp = waNumber.trim(); return s }); setWaEdit(false) }}>{tr('confirmNumber')}</button><button className="btn small ghost" onClick={() => setWaEdit(false)}>{tr('cancel')}</button></div>
        : <button className="btn small ghost" onClick={() => { setWaNumber(c?.whatsapp || c?.phone || ''); setWaEdit(true) }}>{tr('edit')} — {tr('whatsappNumber')}</button>}
        <p className="small muted">{tr('previewMessage')}:</p>
        <p className="small" style={{ background: 'var(--surface2)', padding: 10, borderRadius: 8 }}>{msg}</p>
        <p className="small" style={{ color: 'var(--warning)' }}>{tr('manualNote')}</p>
        <div className="row"><a className="btn small" href={waUrl} target="_blank" rel="noreferrer" onClick={() => update((s) => { const ex = s.whatsapp.find((w) => w.ticketId === ticket.id); if (ex) ex.status = 'Sending'; else s.whatsapp.push({ id: uid('wa'), ticketId: ticket.id, to: c?.whatsapp || '', message: msg, status: 'Sending', at: new Date().toISOString().slice(0, 16).replace('T', ' ') }); return s })}>{tr('sendViaWhatsapp')}</a>
        <button className="btn small ghost" onClick={() => update((s) => { const ex = s.whatsapp.find((w) => w.ticketId === ticket.id); if (ex) { ex.status = 'Sent'; ex.at = new Date().toISOString().slice(0, 16).replace('T', ' ') } return s })}>{tr('markSent')}</button></div>
        <h3 className="mt">{tr('deliveryHistory')}</h3>{state.whatsapp.filter((w) => w.ticketId === ticket.id).map((w) => <p key={w.id} className="small">{w.at} — {w.to} — <b>{w.status}</b></p>)}
        {ticket.selfCheck.length > 0 && <><h3 className="mt">{tr('selfCheck')}</h3><p className="small muted">{tr('selfCheckNote')}</p>{ticket.selfCheck.map((s, i) => <p key={i} className="small">{s.label}: {s.result} ({s.method === 'auto' ? tr('auto') : tr('manual')} — {s.source})</p>)}</>}
      </div>
    </div>
  </div>)
}

function AccountsPage({ state, update, tr, focusAccountId }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; tr: (k: DictKey) => string; focusAccountId?: string }) {
  const [filter, setFilter] = useState('all')
  // Opened from a notification: show the linked account (filter to its
  // status) and highlight its row.
  useEffect(() => {
    if (!focusAccountId) return
    const acc = state.accounts.find((a) => a.id === focusAccountId)
    if (acc) setFilter(acc.status)
    const el = document.getElementById(`account-row-${focusAccountId}`)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [focusAccountId])
  const [name, setName] = useState(''); const [username, setUsername] = useState(''); const [pin, setPin] = useState('')
  const filtered = state.accounts.filter((a) => filter === 'all' || a.status === filter)
  const pending = state.accounts.filter((a) => a.status === 'pending')
  const [rejectId, setRejectId] = useState<string | null>(null)
  function decide(id: string, status: 'approved' | 'rejected') {
    // Reject goes through the in-app modal (never window.confirm()).
    if (status === 'rejected') { setRejectId(id); return }
    applyDecision(id, status)
  }
  function applyDecision(id: string, status: 'approved' | 'rejected') {
    update((s) => {
      const acc = s.accounts.find((a) => a.id === id); if (!acc) return s
      acc.status = status
      const title = status === 'approved' ? tr('accountApprovedTitle') : tr('accountRejectedTitle')
      const body = status === 'approved' ? tr('accountApprovedMsg') : tr('accountRejectedMsg')
      s.notifications.unshift({ id: uid('n'), at: new Date().toISOString().slice(0, 16).replace('T', ' '), title: `${title} — ${acc.name}`, body, read: false, target: { kind: 'accounts', accountId: id } })
      return s
    })
  }
  function registerDemo() {
    if (!name.trim() || !username.trim() || pin.length < 4) return
    if (username.trim().toLowerCase() === ADMIN_USERNAME) { alert(tr('adminUsernameTaken')); return }
    if (state.accounts.some((a) => (a.username || '').toLowerCase() === username.trim().toLowerCase())) { alert(tr('usernameTaken')); return }
    const newId = uid('ac')
    update((s) => {
      s.accounts.push({ id: newId, name: name.trim(), username: username.trim(), email: '', phone: '', role: 'staff', status: 'pending', pin, createdAt: todayStr(), demo: true })
      s.notifications.unshift({ id: uid('n'), at: new Date().toISOString().slice(0, 16).replace('T', ' '), title: tr('accountApprovals'), body: `${name.trim()} — ${tr('pending')}`, read: false, target: { kind: 'accounts', accountId: newId } })
      return s
    })
    setName(''); setUsername(''); setPin('')
  }
  return (<div><p className="muted small">{tr('accountsDesc')}</p>
    <div className="card mb"><h3>{tr('pending')} ({pending.length})</h3>{pending.length === 0 ? <p className="muted">{tr('noPending')}</p> : pending.map((a) => <div key={a.id} className="row-between" style={{ borderTop: '1px solid var(--border)', padding: '8px 0', background: a.id === focusAccountId ? 'rgba(244,122,32,.08)' : undefined, borderRadius: 8 }}><span><b>{a.name}</b> — {a.username || a.email}{a.phone ? ` · ${a.phone}` : ''} <span className="badge">{tr('pending')}</span></span><span className="row"><button className="btn small" onClick={() => decide(a.id, 'approved')}>{tr('approve')}</button><button className="btn small ghost" onClick={() => decide(a.id, 'rejected')}>{tr('reject')}</button></span></div>)}</div>
    <div className="card mb"><h3>{tr('registerAccount')}</h3><div className="row"><input style={{ maxWidth: 220 }} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('fullName')} /><input style={{ maxWidth: 200 }} value={username} onChange={(e) => setUsername(e.target.value)} placeholder={tr('username')} autoComplete="off" /><input style={{ maxWidth: 160 }} type="password" value={pin} onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))} inputMode="numeric" placeholder={tr('pin')} autoComplete="off" /><button className="btn small" disabled={!name.trim() || !username.trim() || pin.length < 4} onClick={registerDemo}>{tr('create')}</button></div></div>
    <div className="row mb"><select style={{ maxWidth: 200 }} value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">{tr('all')}</option><option value="pending">{tr('pending')}</option><option value="approved">{tr('approved')}</option><option value="rejected">{tr('rejected')}</option></select></div>
    <div className="card"><table><thead><tr><th>{tr('customerName')}</th><th>Email</th><th>{tr('role')}</th><th>{tr('status')}</th><th>{tr('createdAt')}</th><th></th></tr></thead><tbody>
      {filtered.map((a) => <tr key={a.id} id={`account-row-${a.id}`} style={a.id === focusAccountId ? { background: 'rgba(244,122,32,.08)' } : undefined}><td>{a.name} {a.demo ? <span className="badge">{tr('demoBadge')}</span> : null}</td><td>{a.username || a.email || '—'}<br /><span className="muted small">{a.phone}</span></td><td>{a.role === 'admin' ? tr('admin') : a.role === 'staff' ? tr('staff') : tr('customer')}</td><td><span className="badge">{tr(a.status as DictKey)}</span></td><td>{a.createdAt}</td><td>{a.role === 'staff' && a.status !== 'approved' && <button className="btn small" onClick={() => decide(a.id, 'approved')}>{tr('approve')}</button>} {a.role === 'staff' && a.status !== 'rejected' && <button className="btn small ghost" onClick={() => decide(a.id, 'rejected')}>{tr('reject')}</button>}</td></tr>)}
    </tbody></table></div>
    {rejectId && <ConfirmModal title={tr('reject')} message={tr('confirmReject')} confirmLabel={tr('reject')} cancelLabel={tr('back')} danger onCancel={() => setRejectId(null)} onConfirm={() => { const id = rejectId; setRejectId(null); applyDecision(id, 'rejected') }} />}
  </div>)
}

function AssistantChat({ state, tr, lang, setLang, theme, setTheme }: { state: AppState; tr: (k: DictKey) => string; lang: Lang; setLang: (l: Lang) => void; theme: Theme; setTheme: (x: Theme) => void }) {
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState<{ role: 'user' | 'assistant'; text: string }[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [configured, setConfigured] = useState(!!getGeminiKey())
  function context(): string {
    const pending = state.accounts.filter((a) => a.role === 'staff' && a.status === 'pending').map((a) => a.name).join(', ') || 'none'
    const waiting = state.tickets.filter((x) => x.stage === 'Waiting for Customer Approval').map((x) => `${x.id} (${x.diagnosis.recommendedRepair}, ${x.diagnosis.estimatedCost || x.diagnosis.genuinePrice})`).join('; ') || 'none'
    const today = state.bookings.filter((b) => b.date === todayStr()).length
    return `Pending staff accounts: ${pending}. Waiting for customer approval: ${waiting}. Today's bookings: ${today}. Inspection fee: ${state.inspectionFee}. Tickets: ${state.tickets.map((x) => `${x.id} — ${x.stage}`).join('; ')}`
  }
  async function send() {
    const text = input.trim(); if (!text || sending) return
    setMsgs((m) => [...m, { role: 'user', text }]); setInput(''); setSending(true)
    const raw = await geminiReply(text, context())
    setSending(false)
    let reply = raw; let confirm = ''
    if (raw.includes('ACTION:THEME_DARK')) { setTheme('dark'); reply = raw.replace('ACTION:THEME_DARK', ''); confirm = lang === 'ar' ? 'تم تفعيل الوضع الداكن.' : 'Dark mode enabled.' }
    else if (raw.includes('ACTION:THEME_LIGHT')) { setTheme('light'); reply = raw.replace('ACTION:THEME_LIGHT', ''); confirm = lang === 'ar' ? 'تم تفعيل الوضع الفاتح.' : 'Light mode enabled.' }
    else if (raw.includes('ACTION:LANG_EN')) { setLang('en'); reply = raw.replace('ACTION:LANG_EN', ''); confirm = 'Language set to English.' }
    else if (raw.includes('ACTION:LANG_AR')) { setLang('ar'); reply = raw.replace('ACTION:LANG_AR', ''); confirm = 'تم تغيير اللغة إلى العربية.' }
    const clean = reply.trim()
    setMsgs((m) => [...m, ...(clean ? [{ role: 'assistant' as const, text: clean }] : []), ...(confirm ? [{ role: 'assistant' as const, text: confirm }] : [])])
  }
  return (<>
    <button className="robot-fab" onClick={() => setOpen(!open)} title={tr('assistant')} aria-label={tr('assistant')}><img src="/assets/robot.png" alt={tr('assistant')} /></button>
    {open && <div className="card assistant-panel" style={{ position: 'fixed', bottom: 86, insetInlineEnd: 20, zIndex: 50, width: 360, maxWidth: 'calc(100vw - 40px)', maxHeight: '70vh', display: 'flex', flexDirection: 'column' }}>
      <div className="row-between"><b>{tr('assistantTitle')}</b><span className="badge">{configured ? tr('configured') : tr('notConfigured')}</span></div>
      <p className="small muted">{tr('assistantNote')} ({GEMINI_MODEL})</p>
      <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {msgs.length === 0 && <p className="small muted">{tr('assistantEmpty')}</p>}
        {msgs.map((m, i) => <p key={i} className="small" style={{ background: m.role === 'user' ? 'var(--orange)' : 'var(--surface2)', color: m.role === 'user' ? '#fff' : 'inherit', padding: 10, borderRadius: 10, alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start' }}>{m.text}</p>)}
        {sending && <p className="small muted">…</p>}
      </div>
      <div className="row mt"><input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder={tr('assistantPlaceholder')} /><button className="btn small" disabled={!input.trim() || sending} onClick={send} aria-label={tr('assistant')}><SendIcon /></button></div>
    </div>}
  </>)
}

function CustomersPage({ state, tr, lang, selectedId, setSelectedId }: { state: AppState; tr: (k: DictKey) => string; lang: Lang; selectedId: string; setSelectedId: (id: string) => void }) {
  const [q, setQ] = useState('')
  const filtered = state.customers.filter((c) => `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q.toLowerCase()))
  const sel = state.customers.find((c) => c.id === selectedId)
  return (<div><input style={{ maxWidth: 320 }} placeholder={tr('search')} value={q} onChange={(e) => setQ(e.target.value)} />
    <div className="grid mt" style={{ gridTemplateColumns: '340px 1fr' }}>
      <div className="card">{filtered.map((c) => <button key={c.id} className="nav-btn" onClick={() => setSelectedId(c.id)}><span style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--orange)', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 700 }}>{initials(c.name)}</span><span><b>{c.name}</b><br /><span className="small muted">{c.phone}</span></span></button>)}</div>
      <div className="card">{!sel ? <p className="muted">{tr('selectTicket')}</p> : <>
        <div className="row"><span style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--orange)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 20, fontWeight: 700 }}>{initials(sel.name)}</span><div><h2>{sel.name}</h2><p className="muted small">{sel.email}<br />{sel.phone} · WhatsApp {sel.whatsapp}</p><p className="small">{tr('status')}: <span className="badge">{tr('approved')}</span></p></div></div>
        <h3>{tr('devices')}</h3>{state.devices.filter((d) => d.customerId === sel.id).map((d) => <p key={d.id}>{d.model} — {d.serial} <span className="badge">{d.category}</span></p>)}
        <h3>{tr('repairHistory')}</h3>{state.tickets.filter((x) => x.customerId === sel.id).map((x) => { const w = x.stage === 'Delivered' ? warrantyFor(x.diagnosis.partChoice, deliveryDateOf(x)) : null; return <p key={x.id} className="small">{x.id} — {x.reportedIssue} · {x.stage} {w && <><span className="badge green">{w.label}</span> <span className="badge">{w.status}</span> {w.start} → {w.end}</>}</p> })}
        <p className="small muted">{tr('warrantyStarts')}</p>
      </>}</div>
    </div></div>)
}

function ReportView({ ticket, state, tr, lang }: { ticket: Ticket; state: AppState; tr: (k: DictKey) => string; lang: Lang }) {
  const c = state.customers.find((x) => x.id === ticket.customerId); const d = state.devices.find((x) => x.id === ticket.deviceId)
  const counts = { total: 0, pass: 0, fail: 0, damaged: 0, notWorking: 0, notTested: 0, notApplicable: 0 } as Record<string, number>
  ticket.checklist.forEach((r) => { counts.total++; const k = r.result === '' ? 'notTested' : r.result === 'not-working' ? 'notWorking' : r.result === 'not-applicable' ? 'notApplicable' : r.result; if (k in counts) counts[k]++ })
  return (<div className="report" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
    <div className="row-between"><img src="/assets/logo-light.png" alt="Macintosh" /><div style={{ textAlign: 'end' }}><b>Macintosh</b><br /><span className="small">Dokki — 73 Zahraa Street<br />Sun–Thu 10 AM–8 PM</span></div></div>
    <h1>{tr('report')}</h1><p className="small muted">{tr('reportFromData')}</p>
    <table><tbody>
      <tr><td><b>{tr('customerName')}</b></td><td>{c?.name}</td><td><b>Phone</b></td><td>{c?.phone}</td></tr>
      <tr><td><b>{tr('repairId')}</b></td><td>{ticket.id}</td><td><b>{tr('receptionDate')}</b></td><td>{ticket.receptionDate}</td></tr>
      <tr><td><b>{tr('model')}</b></td><td>{d?.model} {d?.year ? `(${d.year})` : ''}</td><td><b>{tr('serial')}</b></td><td>{d?.serial || '—'}</td></tr>
      <tr><td><b>{tr('inspectionType')}</b></td><td>{ticket.inspectionType || '—'}</td><td><b>{tr('customerReportedIssue')}</b></td><td>{ticket.reportedIssue}</td></tr>
    </tbody></table>
    <h3>{tr('inspectionResults')}</h3><table><thead><tr><th>Item</th><th>{tr('status')}</th><th>{tr('notes')}</th></tr></thead><tbody>{ticket.checklist.map((r) => <tr key={r.itemId}><td>{r.itemId}</td><td>{r.result || tr('notTested')}</td><td>{r.note}</td></tr>)}</tbody></table>
    <p className="small">{tr('summaryCounts')}: {tr('total')} {counts.total} · {tr('passed')} {counts.pass} · {tr('failed')} {counts.fail} · {tr('damaged')} {counts.damaged} · {tr('notWorking')} {counts.notWorking} · {tr('notTested')} {counts.notTested} · {tr('notApplicable')} {counts.notApplicable}</p>
    <h3>{tr('initialCondition')}</h3><p>{ticket.initialCondition || '—'}</p>
    <h3>{tr('internals')}</h3><p className="small">{tr('diagnosticTool')}: {ticket.internals.toolName || '—'} · {tr('batteryHealth')}: {ticket.internals.batteryHealthPct || '—'} · {tr('cycleCount')}: {ticket.internals.cycleCount || '—'} · {tr('storageTotal')}: {ticket.internals.storageTotal || '—'} · {tr('storageFree')}: {ticket.internals.storageFree || '—'} · {tr('ram')}: {ticket.internals.ram || '—'}</p>
    <h3>{tr('receptionNotes')}</h3><p>{ticket.receptionNotes || '—'}</p>
    {ticket.photos.length > 0 && <><h3>{tr('photos')}</h3><div className="row">{ticket.photos.map((p, i) => <img key={i} src={p} alt="" style={{ width: 140, height: 140, objectFit: 'cover' }} />)}</div></>}
    <h3>{tr('customerAck')}</h3><p className="small muted">{tr('inspectionFee')}: {state.inspectionFee} — {ACCEPTED_PAYMENTS.join(' / ')} · {tr('acceptedMethods')}</p>
    <div style={{ borderTop: '1px solid #ddd', marginTop: 24, paddingTop: 12 }}><p>{tr('signature')}: ______________________ &nbsp;&nbsp; {tr('date')}: __________</p></div>
  </div>)
}

function ReportsPage({ state, tr, lang, showFor, setShowFor }: { state: AppState; tr: (k: DictKey) => string; lang: Lang; showFor: string; setShowFor: (id: string) => void }) {
  const ticket = state.tickets.find((x) => x.id === showFor)
  const completed = state.tickets.filter((x) => x.stage === 'Delivered').length
  const waiting = state.tickets.filter((x) => x.stage === 'Waiting for Customer Approval').length
  const ready = state.tickets.filter((x) => x.stage === 'Ready for Collection').length
  const stageCounts = STAGES.map((s) => ({ stage: s, n: state.tickets.filter((x) => x.stage === s).length }))
  const maxStage = Math.max(1, ...stageCounts.map((c) => c.n))
  return (<div><div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end' }}>{ticket && <button className="btn" onClick={() => window.print()}>{tr('print')}</button>}</div>
    <div className="grid kpis no-print">{[
      { label: tr('totalTickets'), n: state.tickets.length, icon: 'ticket' as IconName },
      { label: tr('completedRepairs'), n: completed, icon: 'check' as IconName },
      { label: tr('waitingApproval'), n: waiting, icon: 'alert' as IconName },
      { label: tr('readyCollection'), n: ready, icon: 'package' as IconName },
    ].map((k) => <div key={k.label} className="card kpi"><span className="kpi-ic"><Ic name={k.icon} size={21} /></span><div><b>{k.n}</b><span>{k.label}</span></div></div>)}</div>
    <div className="card no-print"><div className="row-between"><h3>{tr('repairStatusOverview')}</h3></div>
      {stageCounts.map((c) => <div key={c.stage} className="stat-bar"><span className="stat-label">{c.stage}</span><span className="track"><span className="fill" style={{ width: `${Math.round((c.n / maxStage) * 100)}%` }} /></span><b>{c.n}</b></div>)}
    </div>
    <div className="row mb no-print">{state.tickets.map((x) => <button key={x.id} className="btn small ghost" onClick={() => setShowFor(x.id)}>{x.id} — {tr('generateReport')}</button>)}</div>
    {ticket ? <ReportView ticket={ticket} state={state} tr={tr} lang={lang} /> : <div className="card no-print"><p className="muted">{tr('selectTicket')}</p></div>}</div>)
}

// Where a notification leads. New notifications carry an explicit target;
// older saved ones (no target) are resolved by parsing their text: a ticket
// id (MC-…), a booking id (BK-…), or the staff name in an approval notice.
function resolveNotifTarget(n: AppNotification, state: AppState): NotificationTarget | null {
  if (n.target) return n.target
  const text = `${n.title} ${n.body}`
  const mc = text.match(/MC-\d+/)
  if (mc && state.tickets.some((x) => x.id === mc[0])) return { kind: 'ticket', ticketId: mc[0] }
  const bk = text.match(/BK-\d+/)
  if (bk && state.bookings.some((x) => x.id === bk[0])) return { kind: 'booking', bookingId: bk[0] }
  const acc = state.accounts.find((a) => a.role === 'staff' && a.name && text.includes(a.name))
  if (acc) return { kind: 'accounts', accountId: acc.id }
  return null
}

function NotificationsPage({ state, update, tr, onOpenTicket, onOpenAccounts, onOpenBooking }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; tr: (k: DictKey) => string; onOpenTicket: (id: string) => void; onOpenAccounts: (id: string) => void; onOpenBooking: (id: string) => void }) {
  function openNotif(n: AppNotification) {
    update((s) => { const x = s.notifications.find((y) => y.id === n.id); if (x) x.read = true; return s })
    const target = resolveNotifTarget(n, state)
    if (!target) return
    if (target.kind === 'ticket') onOpenTicket(target.ticketId)
    else if (target.kind === 'accounts') onOpenAccounts(target.accountId)
    else onOpenBooking(target.bookingId)
  }
  return (<div>
    <p className="small muted">{tr('tapToOpen')}</p>
    <div className="card">{state.notifications.length === 0 ? <p className="muted">{tr('noResults')}</p> : state.notifications.map((n) => {
      const target = resolveNotifTarget(n, state)
      return <button key={n.id} type="button" className={'notif-row' + (!n.read ? ' unread' : '')} onClick={() => openNotif(n)}>
        <span className="notif-main"><span><b>{n.title}</b>{!n.read && <span className="badge red" style={{ marginInlineStart: 8 }}>New</span>}</span><span className="small muted">{n.at} — {n.body}</span></span>
        {target && <span className="notif-chev" aria-hidden="true"><Ic name="chevron" size={18} /></span>}
      </button>
    })}</div>
    <button className="btn ghost mt" onClick={() => update((s) => { s.notifications = s.notifications.map((n) => ({ ...n, read: true })); return s })}>Mark all read</button></div>)
}

function SettingsPage({ state, update, tr, lang, setLang, theme, setTheme }: { state: AppState; update: (fn: (s: AppState) => AppState) => void; tr: (k: DictKey) => string; lang: Lang; setLang: (l: Lang) => void; theme: Theme; setTheme: (x: Theme) => void }) {
  const [fee, setFee] = useState(state.inspectionFee)
  const fileRef = useRef<HTMLInputElement>(null)
  const [pendingImport, setPendingImport] = useState<File | null>(null)
  function exportState() { const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'macintosh-shared-v1.json'; a.click(); URL.revokeObjectURL(a.href) }
  // Import is confirmed with the in-app modal (never window.confirm()).
  function pickImportFile(e: React.ChangeEvent<HTMLInputElement>) { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setPendingImport(f) }
  function doImport() { const f = pendingImport; setPendingImport(null); if (!f) return; const r = new FileReader(); r.onload = () => { try { const parsed = JSON.parse(String(r.result)) as AppState; update(() => parsed) } catch { alert('Invalid JSON') } }; r.readAsText(f) }
  return (<div>
    <div className="card"><h3>{tr('appearance')}</h3><div className="row">
      <label className="small">{tr('language')}<select value={lang} onChange={(e) => setLang(e.target.value as Lang)}><option value="ar">العربية (مصري)</option><option value="en">English</option></select></label>
      <label className="small">{tr('theme')}<select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}><option value="light">{tr('light')} (default)</option><option value="dark">{tr('night')}</option></select></label>
    </div><p className="small muted">Default theme is Light for every new user. Night mode is opt-in and persisted in localStorage.</p></div>
    <div className="card mt"><h3>{tr('inspectionFee')}</h3><div className="row"><input style={{ maxWidth: 200 }} value={fee} onChange={(e) => setFee(e.target.value)} /><button className="btn small" onClick={() => update((s) => ({ ...s, inspectionFee: fee }))}>{tr('setFee')}</button><button className="btn small ghost" onClick={() => { setFee(''); update((s) => ({ ...s, inspectionFee: '' })) }}>{tr('clearFee')}</button></div><p className="small muted">{tr('acceptedMethods')}: {ACCEPTED_PAYMENTS.join(' / ')}</p></div>
    <div className="card mt"><h3>{tr('branchInfo')}</h3><p>{tr('branch')}<br />{tr('hours')} · {tr('closedDays')}</p><p><b>{tr('customerAppLink')}:</b> <a href={CUSTOMER_APP_URL} target="_blank" rel="noreferrer">{CUSTOMER_APP_URL}</a><br /><span className="small muted">{tr('updateAfterDeploy')} (VITE_CUSTOMER_APP_URL)</span></p></div>
    <div className="card mt"><h3>{tr('exportImport')}</h3><p className="small muted">{tr('importWarning')} Two Vercel domains have separate localStorage — v1 does not sync live; see BACKEND.md.</p><div className="row"><button className="btn small" onClick={exportState}>{tr('exportState')}</button><button className="btn small ghost" onClick={() => fileRef.current?.click()}>{tr('importState')}</button><input ref={fileRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={pickImportFile} /></div></div>
    {pendingImport && <ConfirmModal title={tr('importState')} message={tr('importWarning')} confirmLabel={tr('importState')} cancelLabel={tr('back')} danger onCancel={() => setPendingImport(null)} onConfirm={doImport} />}
    <GeminiSettings tr={tr} />
  </div>)
}

function GeminiSettings({ tr }: { tr: (k: DictKey) => string }) {
  const [key, setKey] = useState(''); const [saved, setSaved] = useState(!!getGeminiKey())
  return (<div className="card mt"><h3>Gemini Flash ({GEMINI_MODEL})</h3><p className="small muted">{tr('geminiNote')}</p>
    <p className="small"><span className="badge">{saved ? tr('configured') : tr('notConfigured')}</span></p>
    <div className="row"><input type="password" style={{ maxWidth: 320 }} value={key} onChange={(e) => setKey(e.target.value)} placeholder={tr('geminiKey')} autoComplete="off" />
      <button className="btn small" disabled={!key.trim()} onClick={() => { saveGeminiKey(key); setSaved(true); setKey('') }}>{tr('saveKey')}</button>
      {saved && <button className="btn small ghost" onClick={() => { clearGeminiKey(); setSaved(false) }}>{tr('removeKey')}</button>}</div>
    <p className="small muted">Key is stored in this browser only (localStorage), or set VITE_GEMINI_API_KEY. Never hardcode a key in the code.</p></div>)
}
