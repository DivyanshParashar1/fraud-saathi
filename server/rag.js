// Small in-process retriever over kb/kb.json: BM25 on English tokens + tag boosts.
// User speech may be Hindi/Hinglish/regional, so the query is expanded with English terms
// from the rule classifier (scam type + stage) before scoring.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const KB_PATH = process.env.KB_PATH || path.join(here, '..', 'kb', 'kb.json');

const STOP = new Set('a an the and or of to in on for with is are was were be been it this that you your my me i at by from as if not no do does did can will would should have has had they them their we our us he she his her its about into than then so but also any all what when how who which there here'.split(' '));

const EXPAND = {
  digital_arrest: 'digital arrest police cbi customs video call courier parcel drugs fake officer arrest threat',
  kyc_otp: 'kyc otp account blocked update link bank impersonation one time password',
  fake_customer_care: 'fake customer care helpline number refund search engine',
  upi_collect_qr: 'upi collect request qr code scan receive money pin',
  investment_task: 'investment trading task part time job telegram whatsapp returns profit',
  sextortion: 'sextortion video call blackmail obscene intimate threat',
  electricity_bill: 'electricity bill disconnection power cut sms',
  lottery_prize: 'lottery prize kbc gift winner fee',
  loan_app: 'loan app harassment contacts morphed recovery',
  remote_access: 'remote access anydesk teamviewer screen share app',
  fake_job: 'fake job offer registration fee',
  sim_swap: 'sim swap esim network duplicate sim',
  general: 'cyber fraud report',
  money_lost: 'money lost unauthorised transaction report 1930 cybercrime bank block card dispute liability refund recover ombudsman',
  ongoing: 'immediately disconnect do not pay do not share otp',
};

// Cheap multilingual -> English keyword expansion (no extra LLM call). BM25 only sees Latin tokens, so a Tamil or
// Bengali query would otherwise retrieve nothing. Each entry: [substrings in any script/spelling, English terms].
// Substrings (not whole words) so inflected forms still match, e.g. Tamil போலீஸ்காரர்.
const GLOSSARY = [
  [['पुलिस', 'पोलीस', 'போலீஸ்', 'காவல்', 'পুলিশ', 'పోలీస్', 'పోలీసు', 'પોલીસ', 'ಪೊಲೀಸ್', 'police', 'pulis'], 'police fake officer impersonation'],
  [['cbi', 'सीबीआई', 'சிபிஐ', 'সিবিআই', 'customs', 'कस्टम', 'சுங்க', 'শুল্ক'], 'cbi customs agency fake officer'],
  [['गिरफ्तार', 'अटक', 'கைது', 'গ্রেপ্তার', 'গ্রেফতার', 'అరెస్ట్', 'అరెస్టు', 'ધરપકડ', 'ಬಂಧನ', 'ಅರೆಸ್ಟ್', 'arrest', 'giraftar', 'giraftari'], 'arrest digital arrest threat'],
  [['वीडियो कॉल', 'व्हिडिओ कॉल', 'व्हिडीओ कॉल', 'வீடியோ கால்', 'ভিডিও কল', 'ভিডিও কলে', 'వీడియో కాల్', 'વિડિયો કોલ', 'વીડિયો કોલ', 'ವಿಡಿಯೋ ಕಾಲ್', 'skype', 'video call', 'vdo call'], 'video call'],
  [['पार्सल', 'கூரியர்', 'பார்சல்', 'পার্সেল', 'কুরিয়ার', 'పార్సిల్', 'કુરિયર', 'પાર્સલ', 'ಪಾರ್ಸೆಲ್', 'कूरियर', 'courier', 'parcel', 'fedex'], 'courier parcel drugs customs'],
  [['ड्रग', 'போதைப்', 'মাদক', 'డ్రగ్స్', 'ડ્રગ', 'ಡ್ರಗ್ಸ್', 'नशीले', 'अमली'], 'drugs parcel'],
  [['otp', 'ओटीपी', 'ஓடிபி', 'ওটিপি', 'ఓటీపీ', 'ઓટીપી', 'ಒಟಿಪಿ'], 'otp one time password'],
  [['केवायसी', 'kyc', 'கேஒய்சி', 'கே.ஒய்.சி', 'কেওয়াইসি', 'కేవైసీ', 'કેવાયસી', 'ಕೆವೈಸಿ'], 'kyc update account blocked link'],
  [['बैंक', 'बँक', 'வங்கி', 'ব্যাংক', 'ব্যাঙ্ক', 'బ్యాంక్', 'બેંક', 'ಬ್ಯಾಂಕ್', 'khata', 'खाता', 'खाते', 'கணக்கு', 'অ্যাকাউন্ট', 'একাউন্ট'], 'bank account'],
  [['paise gaye', 'paise kat', 'kat gaye', 'kat gaya', 'पैसे कट', 'पैसे गए', 'पैसे गायब', 'पैसे भेज', 'पैसे ट्रान्सफर', 'पैसे पाठव', 'पैसे गेले', 'பணம் போய', 'பணம் பறிபோ', 'பணத்தை அனுப்ப', 'பணம் அனுப்ப', 'பணம் எடுக்க', 'பணத்தை இழ', 'টাকা কেটে', 'টাকা চলে', 'টাকা পাঠ', 'টাকা হারা', 'టబ్బు పోయ', 'డబ్బు పోయ', 'డబ్బులు పోయ', 'డబ్బు పంపా', 'પૈસા કપાય', 'પૈસા ગયા', 'પૈસા મોકલ', 'ಹಣ ಹೋ', 'ಹಣ ಕಳೆದು', 'ಹಣ ಕಳುಹಿ', 'ಹಣ ವರ್ಗಾ', 'bheja', 'bhej diye', 'transferred'], 'money lost sent unauthorised transaction report 1930 bank'],
  [['यूपीआई', 'युपीआय', 'யுபிஐ', 'ইউপিআই', 'యూపీఐ', 'યુપીઆઈ', 'ಯುಪಿಐ', 'upi', 'gpay', 'phonepe', 'paytm', 'फोनपे', 'जीपे'], 'upi payment collect request'],
  [['क्यूआर', 'qr', 'கியூஆர்', 'কিউআর', 'క్యూఆర్', 'ક્યુઆર', 'ಕ್ಯೂಆರ್'], 'qr code scan receive money'],
  [['लोन', 'कर्ज', 'कर्ज़', 'கடன்', 'ঋণ', 'লোন', 'అప్పు', 'లోన్', 'લોન', 'ಸಾಲ', 'ಲೋನ್'], 'loan app harassment contacts morphed recovery'],
  [['लॉटरी', 'लाटरी', 'லாட்டரி', 'লটারি', 'లాటరీ', 'લોટરી', 'ಲಾಟರಿ', 'kbc', 'इनाम', 'बक्षीस', 'பரிசு', 'পুরস্কার', 'బహుమతి', 'ઇનામ', 'ಬಹುಮಾನ', 'lucky draw'], 'lottery prize winner gift fee'],
  [['नौकरी', 'नोकरी', 'वर्क फ्रॉम होम', 'வேலை', 'চাকরি', 'চাকুরি', 'ఉద్యోగ', 'નોકરી', 'ಉದ್ಯೋಗ', 'naukri', 'part time', 'पार्ट टाइम', 'टास्क', 'டாஸ்க்', 'টাস্ক', 'టాస్క్', 'ટાસ્ક', 'ಟಾಸ್ಕ್'], 'fake job offer part time task registration fee'],
  [['निवेश', 'गुंतवणूक', 'முதலீடு', 'বিনিয়োগ', 'పెట్టుబడి', 'રોકાણ', 'ಹೂಡಿಕೆ', 'ट्रेडिंग', 'ட்ரேடிங்', 'ট্রেডিং', 'ట్రేడింగ్', 'ટ્રેડિંગ', 'ಟ್ರೇಡಿಂಗ್', 'nivesh', 'trading', 'crypto', 'क्रिप्टो', 'मुनाफा', 'லாபம்', 'লাভ', 'లాభం', 'નફો', 'ಲಾಭ', 'telegram', 'टेलीग्राम', 'டெலிகிராம்', 'টেলিগ্রাম', 'టెలిగ్రామ్'], 'investment trading task telegram whatsapp returns profit'],
  [['ब्लैकमेल', 'ब्लॅकमेल', 'धमकी', 'धमकावले', 'மிரட்ட', 'ப்ளாக்மெயில்', 'பிளாக்மெயில்', 'ব্ল্যাকমেইল', 'ব্ল্যাকমেল', 'হুমকি', 'బ్లాక్‌మెయిల్', 'బ్లాక్ మెయిల్', 'బెదిరి', 'બ્લેકમેલ', 'ધમકી', 'ಬ್ಲ್ಯಾಕ್‌ಮೇಲ್', 'ಬ್ಲ್ಯಾಕ್ ಮೇಲ್', 'ಬೆದರಿಕೆ', 'dhamki', 'blackmail'], 'blackmail threat'],
  [['अश्लील', 'आपत्तिजनक', 'आक्षेपार्ह', 'நிர்வாண', 'ஆபாச', 'নগ্ন', 'অশ্লীল', 'আপত্তিকর', 'నగ్న', 'అశ్లీల', 'નગ્ન', 'અશ્લીલ', 'ನಗ್ನ', 'ಅಶ್ಲೀಲ', 'nude', 'naked', 'viral', 'वायरल', 'வைரல்', 'ভাইরাল', 'వైరల్', 'વાયરલ', 'ವೈರಲ್'], 'sextortion blackmail obscene intimate video call threat viral'],
  [['बिजली', 'वीज', 'மின்சார', 'மின் கட்டண', 'বিদ্যুৎ', 'కరెంట్', 'విద్యుత్', 'વીજળી', 'ವಿದ್ಯುತ್', 'bijli', 'electricity'], 'electricity bill disconnection power cut sms'],
  [['सिम', 'சிம்', 'সিম', 'సిమ్', 'સિમ', 'ಸಿಮ್', 'esim', 'ई-सिम'], 'sim swap esim network duplicate sim'],
  [['एनीडेस्क', 'anydesk', 'teamviewer', 'अ‍ॅनीडेस्क', 'அனிடெஸ்க்', 'এনিডেস্ক', 'అనీడెస్క్', 'એનીડેસ્ક', 'ಎನಿಡೆಸ್ಕ್', 'स्क्रीन शेयर', 'screen share', 'रिमोट', 'ரிமோட்', 'রিমোট', 'రిమోట్', 'રિમોટ', 'ರಿಮೋಟ್', 'ऐप डाउनलोड', 'app download', 'apk'], 'remote access anydesk teamviewer screen share app'],
  [['कस्टमर केयर', 'ग्राहक सेवा', 'हेल्पलाइन', 'வாடிக்கையாளர்', 'கஸ்டமர் கேர்', 'গ্রাহক সেবা', 'কাস্টমার কেয়ার', 'కస్టమర్ కేర్', 'ગ્રાહક સેવા', 'કસ્ટમર કેર', 'ಗ್ರಾಹಕ ಸೇವೆ', 'ಕಸ್ಟಮರ್ ಕೇರ್', 'customer care', 'helpline'], 'fake customer care helpline number refund search engine'],
  [['रिफंड', 'परतावा', 'பணத்தைத் திரும்ப', 'ரீஃபண்ட்', 'ரீபண்ட்', 'রিফান্ড', 'ফেরত', 'రీఫండ్', 'રિફંડ', 'ರಿಫಂಡ್', 'refund', 'wapas', 'वापस'], 'refund customer care'],
  [['साइबर', 'सायबर', 'சைபர்', 'সাইবার', 'సైబర్', 'સાયબર', 'ಸೈಬರ್', 'fraud', 'dhokha', 'धोखा', 'फसवणूक', 'மோசடி', 'প্রতারণা', 'మోసం', 'છેતરપિંડી', 'ವಂಚನೆ'], 'cyber fraud report'],
];

function expandQuery(text) {
  const t = String(text || '').toLowerCase();
  const extra = [];
  for (const [keys, en] of GLOSSARY) if (keys.some((k) => t.includes(k.toLowerCase()))) extra.push(en);
  return extra.join(' ');
}

function tokenize(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
}

let KB = [];
let index = null;

export function loadKB() {
  if (!existsSync(KB_PATH)) { KB = []; index = null; return 0; }
  KB = JSON.parse(readFileSync(KB_PATH, 'utf8'));
  const docs = KB.map((c) => tokenize(`${c.title} ${c.title} ${(c.tags || []).join(' ')} ${c.text}`));
  const df = new Map();
  docs.forEach((d) => new Set(d).forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const avgdl = docs.reduce((a, d) => a + d.length, 0) / Math.max(1, docs.length);
  index = { docs, df, avgdl, N: docs.length };
  return KB.length;
}

function bm25(qTokens, i, k1 = 1.4, b = 0.75) {
  const d = index.docs[i];
  const tf = new Map();
  d.forEach((w) => tf.set(w, (tf.get(w) || 0) + 1));
  let s = 0;
  for (const q of qTokens) {
    const f = tf.get(q); if (!f) continue;
    const n = index.df.get(q) || 0;
    const idf = Math.log(1 + (index.N - n + 0.5) / (n + 0.5));
    s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.length / index.avgdl));
  }
  return s;
}

export function retrieve({ text = '', scamType = 'general', stage = 'unknown', k = 6 } = {}) {
  if (!index) loadKB();
  if (!KB.length) return [];
  const q = tokenize(`${text} ${expandQuery(text)} ${EXPAND[scamType] || ''} ${EXPAND[stage] || ''}`);
  const scored = KB.map((c, i) => {
    let s = bm25(q, i);
    if ((c.scam_types || []).includes(scamType)) s += 4;
    if (stage === 'money_lost' && (c.tags || []).some((t) => ['immediate', '1930', 'cfcfrms', 'liability', 'zero-liability', 'bank-dispute', 'escalation', 'ombudsman', 'upi'].includes(t))) s += 2;
    if (stage === 'ongoing' && (c.tags || []).includes('immediate')) s += 1.5;
    return { c, s };
  }).sort((a, b) => b.s - a.s);
  const out = [];
  const seen = new Set();
  const pin = (tags) => {
    const hit = scored.find((x) => !seen.has(x.c.id) && (x.c.tags || []).some((t) => tags.includes(t)));
    if (hit) { out.push(hit.c); seen.add(hit.c.id); }
  };
  // Ground the non-negotiables: the 1930 / reporting guidance always, and the RBI liability rules once money is gone.
  if (stage === 'money_lost' || stage === 'ongoing') pin(['1930', 'cfcfrms']);
  if (stage === 'money_lost') { pin(['zero-liability', 'day-bands']); pin(['ombudsman', 'escalation']); }
  if (!out.length) pin(['immediate']);
  for (const { c, s } of scored) {
    if (out.length >= k) break;
    if (s <= 0 || seen.has(c.id)) continue;
    out.push(c); seen.add(c.id);
  }
  return out;
}

export function getChunk(id) {
  if (!index) loadKB();
  return KB.find((c) => c.id === id) || null;
}

export function kbSize() {
  if (!index) loadKB();
  return KB.length;
}
