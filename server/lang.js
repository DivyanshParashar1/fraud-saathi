// Language helpers: detect the user's language from text, map codes for STT/TTS, and name them.

export const LANGS = {
  'hi-IN': { name: 'Hindi', native: 'हिन्दी', tts: 'hi-IN', speech: 'hi-IN' },
  'hi-en': { name: 'Hinglish', native: 'Hinglish', tts: 'hi-en', speech: 'hi-IN' },
  'en-IN': { name: 'English', native: 'English', tts: 'en-IN', speech: 'en-IN' },
  'bn-IN': { name: 'Bengali', native: 'বাংলা', tts: 'bn-IN', speech: 'bn-IN' },
  'gu-IN': { name: 'Gujarati', native: 'ગુજરાતી', tts: 'gu-IN', speech: 'gu-IN' },
  'kn-IN': { name: 'Kannada', native: 'ಕನ್ನಡ', tts: 'kn-IN', speech: 'kn-IN' },
  'ml-IN': { name: 'Malayalam', native: 'മലയാളം', tts: 'ml-IN', speech: 'ml-IN' },
  'mr-IN': { name: 'Marathi', native: 'मराठी', tts: 'mr-IN', speech: 'mr-IN' },
  'pa-IN': { name: 'Punjabi', native: 'ਪੰਜਾਬੀ', tts: 'pa-IN', speech: 'pa-IN' },
  'ta-IN': { name: 'Tamil', native: 'தமிழ்', tts: 'ta-IN', speech: 'ta-IN' },
  'te-IN': { name: 'Telugu', native: 'తెలుగు', tts: 'te-IN', speech: 'te-IN' },
};

// Unicode script ranges -> language code (Devanagari is ambiguous between Hindi and Marathi).
const SCRIPTS = [
  [/[ঀ-৿]/g, 'bn-IN'],
  [/[઀-૿]/g, 'gu-IN'],
  [/[ಀ-೿]/g, 'kn-IN'],
  [/[ഀ-ൿ]/g, 'ml-IN'],
  [/[਀-੿]/g, 'pa-IN'],
  [/[஀-௿]/g, 'ta-IN'],
  [/[ఀ-౿]/g, 'te-IN'],
  [/[ऀ-ॿ]/g, 'hi-IN'],
];

// Common Romanised Hindi words. If enough appear in Latin text, the user is speaking Hinglish.
const HINGLISH = new Set(('hai hain tha thi the nahi nahin kya kyu kyun kaise kaun mera meri mere mujhe maine humne hum aap ' +
  'aapka apna bola bol raha rahi raha kar karo kiya diya diye gaya gaye gayi kat abhi paise paisa rupaye rupay hazaar hazar ' +
  'lakh bhai ji wala wali bata batao bataya phone pe par se ko ka ki ke ne aur bhi toh ho hoga hogi kuch sab jaldi madad ' +
  'ghabra ghabraiye pehle minute ghante kal aaj dhokha bank mein main band khata naam').split(' '));

const MARATHI_HINTS = /(आहे|आहेत|नाही|नाहीत|माझ्या|माझे|मला|झाले|केले|आणि|पैसे गेले|गेले|सांगितला|सांगितले|करायला|काय करावे|खात्यातून|तुमच्या|करू नका|नका)/;

export function detectLanguage(text = '') {
  const t = String(text);
  let best = null, bestCount = 0;
  for (const [re, code] of SCRIPTS) {
    const n = (t.match(re) || []).length;
    if (n > bestCount) { best = code; bestCount = n; }
  }
  if (best && bestCount >= 2) {
    if (best === 'hi-IN' && MARATHI_HINTS.test(t)) return 'mr-IN';
    return best;
  }
  const words = t.toLowerCase().match(/[a-z]+/g) || [];
  if (!words.length) return 'en-IN';
  const hits = words.filter((w) => HINGLISH.has(w)).length;
  return hits >= 2 && hits / words.length >= 0.15 ? 'hi-en' : 'en-IN';
}

// Gnani STT reports the script-based language. Hindi STT output in Latin letters is Hinglish.
export function normaliseDetected(code, transcript = '') {
  if (!code) return detectLanguage(transcript);
  const c = String(code);
  if (c.startsWith('hi') || c.startsWith('en')) {
    const guess = detectLanguage(transcript);
    if (guess === 'hi-en' || guess === 'hi-IN' || guess === 'en-IN') return guess;
  }
  return LANGS[c] ? c : detectLanguage(transcript);
}

export function langName(code) {
  return (LANGS[code] || LANGS['en-IN']).name;
}

export function ttsLang(code) {
  return (LANGS[code] || LANGS['en-IN']).tts;
}
