// Macintosh Reception — Gemini Flash assistant.
// Model chosen by Mohamed: Google Gemini Flash (gemini-2.5-flash).
// The API key comes from Settings (stored in this browser's localStorage
// only) or the VITE_GEMINI_API_KEY env var — it is NEVER hardcoded here.
// Without a key (or on any API failure) the assistant answers from the
// built-in local replies below, clearly a simulated fallback.
// The assistant only uses facts in the `context` passed in (real reception
// data: tickets, stages, warranty, EGP 50 fee) + the Macintosh facts in
// the system prompt. It never invents prices or phone numbers.
// Theme/language requests return an "ACTION:..." marker that the chat UI
// interprets (switch theme/language, then show a confirmation).

export const GEMINI_MODEL = 'gemini-2.5-flash'
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`
const KEY_STORAGE = 'macintosh-reception-gemini-key'

export function getGeminiKey(): string {
  try {
    const stored = localStorage.getItem(KEY_STORAGE)
    if (stored) return stored
  } catch { /* ignore */ }
  return (import.meta as any).env?.VITE_GEMINI_API_KEY || ''
}

export function saveGeminiKey(key: string) {
  try { localStorage.setItem(KEY_STORAGE, key.trim()) } catch { /* ignore */ }
}

export function clearGeminiKey() {
  try { localStorage.removeItem(KEY_STORAGE) } catch { /* ignore */ }
}

const SYSTEM_PROMPT = `You are the Macintosh reception assistant. Macintosh is an Apple device repair and service centre in Egypt.
Facts you may use (do not invent anything else):
- Branch: 73 Zahraa Street, Dokki.
- Hours: Sunday–Thursday, 10:00 AM–8:00 PM. Closed Friday and Saturday.
- Inspection fee: EGP 50 (paid, not free). Payment methods: InstaPay, Visa, Apple Pay, Vodafone Cash.
- Warranty: genuine parts 12 months, copy parts 3 months. Warranty starts only on delivery day.
- iPhones and iPads are water-resistant, NOT waterproof. Never promise waterproofing after a repair.
- New staff (employee) accounts are Pending until the owner admin (Mohamed Maged) approves them; pending and rejected staff accounts cannot sign in. Customer accounts are auto-approved — customers register and sign in immediately, no approval needed.
Rules:
- Only use the facts above and the facts given in the context below. Never invent prices, phone numbers, addresses, or warranty terms.
- If the user writes in Arabic, reply in Egyptian Arabic dialect. If the user writes in English, reply in English.
- Keep replies short, friendly, and practical.`

export async function geminiReply(message: string, context: string): Promise<string> {
  const key = getGeminiKey()
  if (!key) return localReply(message, context)
  try {
    const res = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: `${SYSTEM_PROMPT}\n\n---\nContext (real reception data — use only these facts):\n${context}\n---\n\nStaff message:\n${message}\n\nReply:` }] }] }),
    })
    if (!res.ok) return localReply(message, context)
    const json: any = await res.json()
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof text === 'string' && text.trim()) return text
    return localReply(message, context)
  } catch {
    return localReply(message, context)
  }
}

function hasArabic(s: string) { return /[\u0600-\u06FF]/.test(s) }

/** Rule-based offline reply. Theme/language requests return ACTION markers. */
export function localReply(message: string, context: string): string {
  const lower = message.toLowerCase()
  const ar = hasArabic(message)
  if (lower.includes('dark') || lower.includes('night') || message.includes('داكن') || message.includes('ليلي') || message.includes('الوضع الليلي') || message.includes('الوضع الداكن')) return 'ACTION:THEME_DARK'
  if (lower.includes('light') || lower.includes('day mode') || message.includes('فاتح') || message.includes('نهاري') || message.includes('الوضع الفاتح')) return 'ACTION:THEME_LIGHT'
  if (lower.includes('english') || message.includes('انجليزي') || message.includes('إنجليزي')) return 'ACTION:LANG_EN'
  if (lower.includes('arabic') || message.includes('عربي') || message.includes('العربية')) return 'ACTION:LANG_AR'
  if (lower.includes('pending') || message.includes('قيد الانتظار') || message.includes('موافقة') || message.includes('حساب')) {
    return ar
      ? `الحسابات: ${context}`
      : `Accounts: ${context}`
  }
  if (lower.includes('warranty') || lower.includes('guarantee') || message.includes('ضمان')) {
    return ar
      ? 'الضمان على حسب القطعة: القطعة الأصلية ضمانها 12 شهر، والقطعة التقليد ضمانها 3 شهور. الضمان بيبدأ من يوم التسليم.'
      : 'Warranty depends on the part: genuine parts carry a 12-month warranty, copy parts a 3-month warranty. The warranty starts on delivery day.'
  }
  if (lower.includes('fee') || lower.includes('inspection') || message.includes('فحص') || message.includes('رسوم')) {
    return ar
      ? 'رسوم الفحص 50 جنيه، والدفع في الفرع بـ InstaPay أو Visa أو Apple Pay أو Vodafone Cash. الفرع شغال من الأحد للخميس من 10 صباحًا لـ 8 مساءً.'
      : 'The inspection fee is EGP 50, payable at the branch by InstaPay, Visa, Apple Pay or Vodafone Cash. The branch is open Sun–Thu, 10:00 AM–8:00 PM.'
  }
  return ar
    ? `أهلًا بيك في استقبال ماكنتوش! اسألني عن تذكرة أو مرحلة صيانة أو حسابات بانتظار الموافقة. بيانات اليوم: ${context}`
    : `Welcome to Macintosh Reception! Ask me about a ticket, a repair stage, or accounts waiting for approval. Today's data: ${context}`
}
