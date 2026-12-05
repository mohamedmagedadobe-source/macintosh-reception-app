// Model-specific inspection checklists.
// Only show hardware that model actually has — e.g. Face ID only on
// compatible iPhone/iPad, Telephoto only on Pro models, Apple Pencil only
// on compatible iPad, MagSafe only where supported.
// Never auto-mark Pass: every item starts untested ('').

export type Category = 'iPhone' | 'iPad' | 'MacBook' | 'iMac' | 'Apple Watch'

export interface CheckItem {
  id: string
  en: string
  ar: string
  /** Return false to hide this item for the given model string. */
  applies?: (model: string) => boolean
}
export interface CheckSection { id: string; en: string; ar: string; items: CheckItem[] }

const has = (...words: string[]) => (m: string) => words.some((w) => m.toLowerCase().includes(w.toLowerCase()))
const isPro = has('pro')
const notSE = (m: string) => !m.toLowerCase().includes('se')

export const CHECKLISTS: Record<Category, CheckSection[]> = {
  iPhone: [
    { id: 'display', en: 'Display & Touch', ar: 'الشاشة واللمس', items: [
      { id: 'iphone-display-touch', en: 'Display & touch response', ar: 'الشاشة واستجابة اللمس' },
      { id: 'iphone-display-true-tone', en: 'True Tone / brightness', ar: 'True Tone / السطوع' },
      { id: 'iphone-display-dead-pixels', en: 'Dead pixels / lines', ar: 'بكسلات ميتة / خطوط' },
    ]},
    { id: 'faceid', en: 'Face ID', ar: 'Face ID', items: [
      { id: 'iphone-face-id', en: 'Face ID unlock', ar: 'فتح Face ID', applies: notSE },
      { id: 'iphone-face-id-camera', en: 'TrueDepth camera', ar: 'كاميرا TrueDepth', applies: notSE },
    ]},
    { id: 'cameras', en: 'Cameras', ar: 'الكاميرات', items: [
      { id: 'iphone-camera-rear', en: 'Rear camera', ar: 'الكاميرا الخلفية' },
      { id: 'iphone-camera-telephoto', en: 'Telephoto lens', ar: 'عدسة Telephoto', applies: isPro },
      { id: 'iphone-camera-front', en: 'Front camera', ar: 'الكاميرا الأمامية' },
      { id: 'iphone-camera-flash', en: 'Flash / LiDAR', ar: 'الفلاش / LiDAR' },
    ]},
    { id: 'audio', en: 'Audio', ar: 'الصوت', items: [
      { id: 'iphone-speaker', en: 'Speaker', ar: 'السماعة' },
      { id: 'iphone-earpiece', en: 'Earpiece', ar: 'سماعة الأذن' },
      { id: 'iphone-mic', en: 'Microphone', ar: 'الميكروفون' },
    ]},
    { id: 'buttons', en: 'Buttons & Haptics', ar: 'الأزرار والاهتزاز', items: [
      { id: 'iphone-buttons', en: 'Volume / power / mute buttons', ar: 'أزرار الصوت والباور' },
      { id: 'iphone-haptics', en: 'Haptics / vibration', ar: 'الاهتزاز Haptics' },
    ]},
    { id: 'battery', en: 'Charging & Battery', ar: 'الشحن والبطارية', items: [
      { id: 'iphone-battery-health', en: 'Battery health %', ar: 'صحة البطارية %' },
      { id: 'iphone-battery-cycles', en: 'Cycle count', ar: 'عدد دورات الشحن' },
      { id: 'iphone-charging-port', en: 'Charging port / cable', ar: 'منفذ الشحن' },
      { id: 'iphone-wireless-charging', en: 'Wireless / MagSafe charging', ar: 'الشحن اللاسلكي / MagSafe' },
    ]},
    { id: 'connectivity', en: 'Connectivity', ar: 'الاتصال', items: [
      { id: 'iphone-wifi', en: 'Wi-Fi', ar: 'Wi-Fi' },
      { id: 'iphone-bluetooth', en: 'Bluetooth', ar: 'Bluetooth' },
      { id: 'iphone-cellular', en: 'Cellular / SIM', ar: 'الشبكة / SIM' },
      { id: 'iphone-gps', en: 'GPS / location', ar: 'GPS' },
    ]},
    { id: 'physical', en: 'Physical Condition', ar: 'الحالة الخارجية', items: [
      { id: 'iphone-physical-frame', en: 'Frame / body', ar: 'الإطار / الجسم' },
      { id: 'iphone-physical-back', en: 'Back glass', ar: 'الزجاج الخلفي' },
      { id: 'iphone-physical-water', en: 'Liquid indicators', ar: 'مؤشرات السوائل' },
    ]},
  ],
  iPad: [
    { id: 'display', en: 'Display', ar: 'الشاشة', items: [
      { id: 'ipad-display', en: 'Display & touch', ar: 'الشاشة واللمس' },
      { id: 'ipad-display-dead-pixels', en: 'Dead pixels / lines', ar: 'بكسلات ميتة / خطوط' },
    ]},
    { id: 'pencil', en: 'Apple Pencil', ar: 'Apple Pencil', items: [
      { id: 'ipad-pencil-pairing', en: 'Apple Pencil pairing', ar: 'اقتران Apple Pencil', applies: has('pro', 'air') },
      { id: 'ipad-pencil-pressure', en: 'Apple Pencil pressure / tilt', ar: 'ضغط وإمالة القلم', applies: has('pro', 'air') },
    ]},
    { id: 'cameras', en: 'Cameras', ar: 'الكاميرات', items: [
      { id: 'ipad-camera-rear', en: 'Rear camera', ar: 'الكاميرا الخلفية' },
      { id: 'ipad-camera-front', en: 'Front camera / Center Stage', ar: 'الكاميرا الأمامية' },
      { id: 'ipad-face-id', en: 'Face ID', ar: 'Face ID', applies: has('pro') },
      { id: 'ipad-touch-id', en: 'Touch ID', ar: 'Touch ID', applies: (m) => !m.toLowerCase().includes('pro') },
    ]},
    { id: 'audio', en: 'Audio', ar: 'الصوت', items: [
      { id: 'ipad-speaker', en: 'Speakers', ar: 'السماعات' },
      { id: 'ipad-mic', en: 'Microphone', ar: 'الميكروفون' },
    ]},
    { id: 'buttons', en: 'Buttons / Security', ar: 'الأزرار / الأمان', items: [
      { id: 'ipad-buttons', en: 'Volume / power buttons', ar: 'أزرار الصوت والباور' },
    ]},
    { id: 'battery', en: 'Charging & Battery', ar: 'الشحن والبطارية', items: [
      { id: 'ipad-battery-health', en: 'Battery health %', ar: 'صحة البطارية %' },
      { id: 'ipad-charging-port', en: 'USB-C port', ar: 'منفذ USB-C' },
    ]},
    { id: 'connectivity', en: 'Connectivity', ar: 'الاتصال', items: [
      { id: 'ipad-wifi', en: 'Wi-Fi', ar: 'Wi-Fi' },
      { id: 'ipad-bluetooth', en: 'Bluetooth', ar: 'Bluetooth' },
      { id: 'ipad-cellular', en: 'Cellular (if equipped)', ar: 'الشبكة (إن وجدت)' },
    ]},
    { id: 'physical', en: 'Physical Condition', ar: 'الحالة الخارجية', items: [
      { id: 'ipad-physical-body', en: 'Body / bend check', ar: 'الجسم / الانحناء' },
      { id: 'ipad-physical-screen', en: 'Screen glass', ar: 'زجاج الشاشة' },
    ]},
  ],
  MacBook: [
    { id: 'display', en: 'Display', ar: 'الشاشة', items: [
      { id: 'macbook-display', en: 'Display / backlight', ar: 'الشاشة / الإضاءة' },
      { id: 'macbook-display-hinge', en: 'Hinge', ar: 'المفصلة' },
    ]},
    { id: 'keyboard', en: 'Keyboard & Trackpad', ar: 'الكيبورد و Trackpad', items: [
      { id: 'macbook-keyboard', en: 'Keyboard — all keys', ar: 'الكيبورد — كل الأزرار' },
      { id: 'macbook-trackpad', en: 'Trackpad click / gestures', ar: 'Trackpad' },
      { id: 'macbook-touch-id', en: 'Touch ID', ar: 'Touch ID' },
    ]},
    { id: 'battery', en: 'Battery & Power', ar: 'البطارية والطاقة', items: [
      { id: 'macbook-battery-health', en: 'Battery health %', ar: 'صحة البطارية %' },
      { id: 'macbook-battery-cycles', en: 'Cycle count', ar: 'عدد الدورات' },
      { id: 'macbook-magsafe', en: 'MagSafe charging', ar: 'شحن MagSafe', applies: has('pro 14', 'pro 16', 'air') },
      { id: 'macbook-power-adapter', en: 'Power adapter', ar: 'الشاحن' },
    ]},
    { id: 'audio-camera', en: 'Audio & Camera', ar: 'الصوت والكاميرا', items: [
      { id: 'macbook-speakers', en: 'Speakers', ar: 'السماعات' },
      { id: 'macbook-mic', en: 'Microphone', ar: 'الميكروفون' },
      { id: 'macbook-camera', en: 'FaceTime camera', ar: 'كاميرا FaceTime' },
    ]},
    { id: 'ports', en: 'Ports & Connectivity', ar: 'المنافذ والاتصال', items: [
      { id: 'macbook-ports-usbc', en: 'USB-C / Thunderbolt ports', ar: 'منافذ USB-C' },
      { id: 'macbook-ports-hdmi', en: 'HDMI / SD slot (if equipped)', ar: 'HDMI / SD' },
      { id: 'macbook-wifi', en: 'Wi-Fi / Bluetooth', ar: 'Wi-Fi / Bluetooth' },
    ]},
    { id: 'security', en: 'Security & Internal', ar: 'الأمان والداخلي', items: [
      { id: 'macbook-find-my', en: 'Find My status', ar: 'حالة Find My' },
      { id: 'macbook-storage', en: 'Storage health', ar: 'صحة التخزين' },
      { id: 'macbook-fans', en: 'Fans / thermals', ar: 'المراوح / الحرارة' },
    ]},
    { id: 'physical', en: 'Physical Condition', ar: 'الحالة الخارجية', items: [
      { id: 'macbook-physical-body', en: 'Body / dents', ar: 'الجسم / الخبطات' },
      { id: 'macbook-physical-screen', en: 'Screen glass', ar: 'زجاج الشاشة' },
    ]},
  ],
  iMac: [
    { id: 'display', en: 'Display', ar: 'الشاشة', items: [
      { id: 'imac-display', en: 'Display / backlight', ar: 'الشاشة / الإضاءة' },
      { id: 'imac-display-dead-pixels', en: 'Dead pixels', ar: 'بكسلات ميتة' },
    ]},
    { id: 'internal', en: 'Internal Hardware', ar: 'الهاردوير الداخلي', items: [
      { id: 'imac-cpu-ram', en: 'CPU / RAM check', ar: 'فحص CPU / RAM' },
      { id: 'imac-storage', en: 'Storage health', ar: 'صحة التخزين' },
      { id: 'imac-fans', en: 'Fans / thermals', ar: 'المراوح / الحرارة' },
    ]},
    { id: 'audio-camera', en: 'Audio & Camera', ar: 'الصوت والكاميرا', items: [
      { id: 'imac-speakers', en: 'Speakers', ar: 'السماعات' },
      { id: 'imac-mic', en: 'Microphone', ar: 'الميكروفون' },
      { id: 'imac-camera', en: 'FaceTime camera', ar: 'كاميرا FaceTime' },
    ]},
    { id: 'ports', en: 'Ports', ar: 'المنافذ', items: [
      { id: 'imac-ports-usbc', en: 'USB-C / Thunderbolt', ar: 'USB-C' },
      { id: 'imac-ports-usba', en: 'USB-A / Ethernet', ar: 'USB-A / Ethernet' },
      { id: 'imac-wifi', en: 'Wi-Fi / Bluetooth', ar: 'Wi-Fi / Bluetooth' },
    ]},
    { id: 'input', en: 'Input Devices', ar: 'أجهزة الإدخال', items: [
      { id: 'imac-magic-keyboard', en: 'Magic Keyboard', ar: 'Magic Keyboard' },
      { id: 'imac-magic-mouse', en: 'Magic Mouse / Trackpad', ar: 'Magic Mouse' },
    ]},
    { id: 'power', en: 'Power & Physical', ar: 'الطاقة والحالة', items: [
      { id: 'imac-power', en: 'Power / boot', ar: 'التشغيل' },
      { id: 'imac-physical', en: 'Body / stand', ar: 'الجسم / القاعدة' },
    ]},
  ],
  'Apple Watch': [
    { id: 'display', en: 'Display', ar: 'الشاشة', items: [
      { id: 'watch-display', en: 'Display & touch', ar: 'الشاشة واللمس' },
      { id: 'watch-display-cracks', en: 'Cracks / scratches', ar: 'كسور / خدوش' },
    ]},
    { id: 'crown', en: 'Digital Crown & Buttons', ar: 'Digital Crown والأزرار', items: [
      { id: 'watch-crown', en: 'Digital Crown rotation', ar: 'دوران Digital Crown' },
      { id: 'watch-side-button', en: 'Side button', ar: 'الزر الجانبي' },
    ]},
    { id: 'sensors', en: 'Sensors', ar: 'الحساسات', items: [
      { id: 'watch-heart', en: 'Heart-rate sensor', ar: 'حساس نبض القلب' },
      { id: 'watch-ecg', en: 'ECG / blood oxygen (if equipped)', ar: 'ECG / الأكسجين' },
      { id: 'watch-gps', en: 'GPS / compass', ar: 'GPS' },
    ]},
    { id: 'audio', en: 'Audio & Haptics', ar: 'الصوت والاهتزاز', items: [
      { id: 'watch-speaker', en: 'Speaker / mic', ar: 'السماعة / الميكروفون' },
      { id: 'watch-haptics', en: 'Haptics', ar: 'الاهتزاز' },
    ]},
    { id: 'battery', en: 'Battery & Charging', ar: 'البطارية والشحن', items: [
      { id: 'watch-battery-health', en: 'Battery health %', ar: 'صحة البطارية %' },
      { id: 'watch-charging', en: 'Charging puck / cable', ar: 'الشحن' },
    ]},
    { id: 'connectivity', en: 'Connectivity', ar: 'الاتصال', items: [
      { id: 'watch-wifi-bt', en: 'Wi-Fi / Bluetooth', ar: 'Wi-Fi / Bluetooth' },
      { id: 'watch-cellular', en: 'Cellular (if equipped)', ar: 'الشبكة (إن وجدت)' },
    ]},
    { id: 'physical', en: 'Physical Condition', ar: 'الحالة الخارجية', items: [
      { id: 'watch-physical-case', en: 'Case / strap', ar: 'الجسم / الحزام' },
      { id: 'watch-water', en: 'Water-resistance note', ar: 'ملاحظة مقاومة الماء' },
    ]},
  ],
}

export function getChecklist(category: Category, model: string): CheckSection[] {
  return CHECKLISTS[category].map((s) => ({
    ...s,
    items: s.items.filter((it) => !it.applies || it.applies(model)),
  })).filter((s) => s.items.length > 0)
}

export function allItemIds(category: Category, model: string): string[] {
  return getChecklist(category, model).flatMap((s) => s.items.map((i) => i.id))
}
