// One conversational turn: redact -> detect language -> rule hints -> retrieve -> LLM decides -> safety overlay.
import { classify, extractFacts, redact, mergeFacts, missingFacts, SCAM_TYPES } from './rules.js';
import { detectLanguage, langName, LANGS, wrongScript } from './lang.js';
import { retrieve, getChunk } from './rag.js';
import { chat, hasLLM } from './llm.js';
import { fallbackTurn, pack } from './templates.js';
import { buildDrafts } from './drafts.js';

const VERDICTS = ['scam', 'likely_scam', 'unclear', 'not_scam'];
const STAGES = ['ongoing', 'money_lost', 'no_loss_yet', 'unknown'];
const ALLOWED_NUMBERS = ['1930', '14448', '112', '100', '181', '1098'];

const FACT_SCHEMA = {
  type: 'object',
  properties: {
    amount: { type: ['number', 'null'] },
    minutes_ago: { type: ['number', 'null'] },
    bank_name: { type: ['string', 'null'] },
    payment_method: { type: ['string', 'null'] },
    transaction_id: { type: ['string', 'null'] },
    suspect_phone: { type: ['string', 'null'] },
    suspect_upi: { type: ['string', 'null'] },
    suspect_link_or_app: { type: ['string', 'null'] },
    platform: { type: ['string', 'null'] },
    victim_name: { type: ['string', 'null'] },
    victim_city: { type: ['string', 'null'] },
  },
  required: ['amount', 'minutes_ago', 'bank_name', 'payment_method', 'transaction_id', 'suspect_phone', 'suspect_upi', 'suspect_link_or_app', 'platform', 'victim_name', 'victim_city'],
  additionalProperties: false,
};

export const TURN_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: VERDICTS },
    scam_type: { type: 'string', enum: Object.keys(SCAM_TYPES) },
    confidence: { type: 'number' },
    stage: { type: 'string', enum: STAGES },
    red_flags: { type: 'array', items: { type: 'string' } },
    facts: FACT_SCHEMA,
    reply: { type: 'string' },
    next_question: { type: ['string', 'null'] },
    plan: { type: 'array', items: { type: 'object', properties: { step: { type: 'string' }, source_id: { type: ['string', 'null'] } }, required: ['step', 'source_id'], additionalProperties: false } },
    summary_en: { type: 'string' },
  },
  required: ['verdict', 'scam_type', 'confidence', 'stage', 'red_flags', 'facts', 'reply', 'next_question', 'plan', 'summary_en'],
  additionalProperties: false,
};

// A single keyword ("police", "KYC") is often a false positive, so the model only sees verdict/type when the rules
// are strong (>= 2 signals, or one signal plus a loss/ongoing cue); otherwise it gets the keywords as a weak hint.
export function hintLine(hint) {
  const strong = hint.verdict === 'scam' || hint.stage === 'money_lost';
  if (strong) return `Rule-based hint (may be wrong; you decide): verdict=${hint.verdict}, scam_type=${hint.scam_type}, stage=${hint.stage}, signals=${JSON.stringify(hint.signals)}.`;
  return `Rule-based hint: weak signal: ${hint.signals.length ? hint.signals.join(', ') : 'none'} (often false positive; decide from the full text, do not anchor on this).`;
}

function scriptRule(code) {
  if (code === 'hi-en') return 'hi-en means Hinglish: Hindi written in Latin letters only (no Devanagari).';
  if (code === 'en-IN') return 'English in Latin letters.';
  return `${code} means ${langName(code)} written in its own script only, never in Latin letters (never Hinglish); for example hi-IN is Devanagari script only. Numbers like 1930, OTP and website names may stay in Latin.`;
}

export function systemPrompt(langCode, chunks, hint) {
  const kb = chunks.map((c) => `[${c.id}] ${c.title}\n${c.text}\n(source: ${c.source_title || c.source_url})`).join('\n\n');
  const types = Object.entries(SCAM_TYPES).map(([k, v]) => `${k}: ${v}`).join('\n');
  return `You are Fraud Saathi, a calm voice helper for people in India who think they are being scammed or have just lost money to a cyber fraud. Users are often elderly, panicking, and speak Hindi, Hinglish or another Indian language.

Your job each turn:
1. DECIDE whether the situation is a scam ("scam", "likely_scam", "unclear", "not_scam"), which scam_type, your confidence (0-1), and the stage: "ongoing" (the scammer is still in contact / pressuring now), "money_lost" (money already left the account), "no_loss_yet", or "unknown". Base the decision on the red flags in the KNOWLEDGE below and the conversation. Never call something safe just because the caller claimed to be an official.
2. EXTRACT facts the user stated (amount in rupees as a number — the amount lost, or the amount demanded if nothing was lost yet, minutes since it happened, bank, payment method, 12-digit transaction ID/UTR, scammer phone/UPI/app/link, platform, user's name and city). Use null for anything not stated. Never invent facts.
3. REPLY to speak aloud: in ${langName(langCode)} (${langCode}) — the SAME language and script the user used. ${scriptRule(langCode)} This applies to the reply, next_question and every plan step. Calm, simple words, at most 70 words, most urgent action first. Write the helpline as 1930.
4. NEXT_QUESTION: if money was lost, ask for the single most useful missing fact (amount, bank/UPI app, how long ago, transaction ID/UTR, scammer's number) in the same language; otherwise a short clarifying question or null.
5. PLAN: 3-6 ordered action steps in the user's language. Each step must come from the KNOWLEDGE; put the chunk id you used in source_id (or null for generic safety advice like "hang up"). Include how to get money back / escalate if money was lost.
6. SUMMARY_EN: a factual first-person English narrative of the incident for a police complaint (only what the user said).

Hard rules:
- If money was lost or might be lost: the first plan step is to call 1930 or report at cybercrime.gov.in immediately.
- If the scammer is still on the line: tell them to hang up / not pay first.
- Never ask for or repeat an OTP, PIN, CVV, password or full card number. If the user shares one, tell them not to share it with anyone.
- Only mention phone numbers, websites, laws, time limits or amounts that appear in the KNOWLEDGE or in the user's own words. If you don't know, say so instead of guessing.
- Do not promise the money will come back.

${hintLine(hint)}

SCAM TYPES:
${types}

KNOWLEDGE (retrieved from official sources):
${kb || '(knowledge base not loaded)'}

Return only JSON matching the schema.`;
}

function parseJSON(s) {
  if (!s) return null;
  try { return JSON.parse(s); } catch { /* try to salvage */ }
  const m = String(s).match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { return null; } }
  return null;
}

const DEV = (s) => String(s || '').replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
const digitsIn = (s) => (DEV(s).match(/\d[\d\s-]{2,}\d|\d{3,}/g) || []).map((n) => n.replace(/\D/g, ''));
const SAFE_HOSTS = ['cybercrime.gov.in', 'sancharsaathi.gov.in', 'cms.rbi.org.in', 'rbi.org.in', 'sachet.rbi.org.in', 'npci.org.in', 'cert-in.org.in', 'mha.gov.in', 'pib.gov.in'];

// Legal citations and time/recovery promises the model must not invent. A phrase is allowed only if the very same
// phrase appears in a retrieved chunk (normalised compare), e.g. the RBI "within 3 working days" liability rule.
const CLAIM_RES = [
  /\bsection\s*\d+[a-z]?/gi, /\bit\s+act\b/gi, /\binformation\s+technology\s+act\b/gi,
  /\bwithin\s+\d+\s*(?:hours?|hrs?|days?|working\s+days?|business\s+days?)\b/gi,
  /\bwill\s+be\s+(?:returned|refunded|recovered)\b/gi, /\bguarantee[ds]?\b/gi,
  /\bpaise\s+wapas\s+(?:mil|aa)\s*\w*/gi, /\bwapas\s+mil\s+jaa?y?enge\b/gi,
  /धारा\s*\d+/g, /वापस\s+मिल\s+(?:जाएंगे|जायेंगे|जाएगा|जायेगा)/g, /\d+\s*(?:घंटे|घण्टे|दिन)\s*(?:में|के\s+अंदर)/g, /घंटे\s+में/g,
];
const norm = (s) => DEV(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Guard on everything the LLM says: drop any sentence with a phone-like number the USER didn't say and the
// knowledge base doesn't contain, or with a website/email that isn't an official domain from the KB.
function makeGuard(userText, chunks) {
  const known = new Set([...ALLOWED_NUMBERS, ...chunks.flatMap((c) => digitsIn(c.text)), ...digitsIn(userText)]);
  const hosts = new Set([...SAFE_HOSTS, ...chunks.map((c) => { try { return new URL(c.source_url).hostname.replace(/^www\./, ''); } catch { return null; } }).filter(Boolean)]);
  const hostOk = (h) => { h = h.toLowerCase().replace(/^www\./, ''); return [...hosts].some((k) => h === k || h.endsWith(`.${k}`)); };
  const kbNorm = chunks.map((c) => norm(c.text)).join(' | ');
  const claimOk = (sent) => CLAIM_RES.every((re) => (sent.match(re) || []).every((m) => kbNorm.includes(norm(m))));
  return (text) => {
    if (!text) return '';
    return String(text).split(/(?<=[.!?।])\s+/).filter((sent) => {
      const numsOk = digitsIn(sent).every((d) => d.length < 5 || known.has(d));
      const urls = DEV(sent).match(/\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:in|com|org|net|co|ly|io|info|xyz|me|app|gov)\b/gi) || [];
      const urlsOk = urls.every((u) => hostOk(u.replace(/^https?:\/\//i, '')));
      const emailOk = !/[\w.+-]+@[\w-]+\.[\w.]+/.test(sent) || /@(rbi\.org\.in|gov\.in|nic\.in)/i.test(sent);
      return numsOk && urlsOk && emailOk && claimOk(sent);
    }).join(' ').trim();
  };
}

// Stage is sticky once money_lost, EXCEPT when the user clearly takes it back in this very turn ("galti se bola").
const CORRECTION = /galti se (?:bol|kah|kaha|bata)|(?:sorry|oops)[,.!\s]+(?:paise|paisa|money|no money)\b.{0,20}(?:nahi|nahin|nhi|not|no)|no money (?:was |has been |got )?(?:taken|debited|lost|sent|gone)|koi pais\w* (?:nahi|nahin|nhi) (?:gaya|gaye|kata|kate)|(?:paise|paisa) (?:nahi|nahin|nhi) (?:gaye|gaya|kate|kata)|nothing (?:was |got )?(?:debited|deducted|taken)|(?:i )?(?:made|did) (?:a )?mistake.{0,40}(?:nothing|no money|not debited|nahi)|(?:मैंने |मैने )?गलती से|पैसे नहीं (?:गए|गये|कटे)|कोई पैसा नहीं (?:गया|कटा)/i;
export const isCorrection = (text) => CORRECTION.test(DEV(text).toLowerCase());

const FACT_KEYS = ['amount', 'amount_demanded', 'minutes_ago', 'bank_name', 'payment_method', 'transaction_id', 'suspect_phone', 'suspect_upi', 'suspect_link_or_app', 'platform', 'victim_name', 'victim_city'];

function cleanFacts(f = {}) {
  const out = {};
  if (!f || typeof f !== 'object' || Array.isArray(f)) return out;
  for (const k of FACT_KEYS) {
    const v = f[k];
    if (v === null || v === undefined || v === '' || typeof v === 'object') continue;
    if (k === 'amount' || k === 'amount_demanded' || k === 'minutes_ago') { const n = Number(v); if (isFinite(n) && n >= 0 && n < 1e10) out[k] = n; continue; }
    out[k] = String(v).slice(0, 120);
  }
  if (out.transaction_id && !/^\w{6,24}$/.test(out.transaction_id.replace(/\s/g, ''))) delete out.transaction_id;
  return out;
}

// The session round-trips through the browser, so treat it as untrusted input.
function sanitizeSession(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return {};
  const history = (Array.isArray(s.history) ? s.history : [])
    .filter((h) => h && typeof h === 'object' && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
    .slice(-12).map((h) => ({ role: h.role, content: h.content.slice(0, 1500) }));
  return { history, facts: cleanFacts(s.facts), stage: STAGES.includes(s.stage) ? s.stage : undefined, lang: LANGS[s.lang] ? s.lang : undefined };
}

export async function runTurn({ session: rawSession = {}, text = '', lang: givenLang } = {}) {
  const session = sanitizeSession(rawSession);
  const history = session.history;
  const { text: safeText, flagged } = redact(String(text).slice(0, 2000));
  // Language: trust STT's detection; otherwise detect from text, but keep the conversation's language when a
  // follow-up is too short to tell (e.g. just a UTR number or "haan").
  const words = (safeText.match(/[\p{L}]+/gu) || []).length;
  let lang = LANGS[givenLang] ? givenLang : detectLanguage(safeText);
  if (!LANGS[givenLang] && session.lang && session.lang !== lang && words < 8) lang = session.lang;
  const allUser = [...history.filter((h) => h.role === 'user').map((h) => h.content), safeText].join(' \n ');
  const hint = classify(allUser);
  // Verdict/type come from the whole conversation, but the stage reflects NOW: the current turn alone, then the
  // previous user turn plus this one, and only then whatever the session had.
  if (history.length) {
    const prevUser = history.filter((h) => h.role === 'user').slice(-1).map((h) => h.content);
    hint.stage = [safeText, [...prevUser, safeText].join(' \n ')].map((x) => classify(x).stage).find((x) => x !== 'unknown') || session.stage || hint.stage;
  }
  const corrected = (session.stage === 'money_lost' || hint.stage === 'money_lost') && isCorrection(safeText);
  if (corrected) { const s = classify(safeText).stage; hint.stage = s === 'money_lost' || s === 'unknown' ? 'no_loss_yet' : s; }
  const ruleFacts = extractFacts(safeText);
  // An amount the scammer is *demanding* is not an amount lost; only keep it once money has actually left.
  if (hint.stage !== 'money_lost' && session.stage !== 'money_lost') { if (ruleFacts.amount) ruleFacts.amount_demanded = ruleFacts.amount; delete ruleFacts.amount; }
  let facts = mergeFacts(session.facts || {}, ruleFacts);
  if (facts.suspect_phone && facts.transaction_id && facts.transaction_id.endsWith(facts.suspect_phone)) delete facts.transaction_id;
  const chunks = retrieve({ text: allUser, scamType: hint.scam_type, stage: session.stage === 'money_lost' ? 'money_lost' : hint.stage, k: 8 });
  const guard = makeGuard(allUser, chunks);

  let verdict, scamType, stage, confidence, reply, nextQ, plan, redFlags, summaryEn;
  let mode = 'rules'; let llmError = null; let llm = null; let scriptFallback = false; let scriptPlan = false;
  if (hasLLM()) {
    try {
      const messages = [
        { role: 'system', content: systemPrompt(lang, chunks, hint) },
        ...history.map((h) => ({ role: h.role, content: h.content })),
        { role: 'user', content: `${safeText}\n\n[Known facts so far: ${JSON.stringify(facts)}]` },
      ];
      const res = await chat(messages, { schema: TURN_SCHEMA });
      llm = res.meta;
      const out = parseJSON(res.content);
      if (!out || !VERDICTS.includes(out.verdict) || typeof out.reply !== 'string') throw new Error('LLM returned unusable JSON');
      verdict = out.verdict;
      // Floor: strong rule evidence can't be overruled into "safe".
      if (hint.verdict === 'scam' && verdict === 'not_scam') verdict = 'likely_scam';
      scamType = SCAM_TYPES[out.scam_type] ? out.scam_type : hint.scam_type;
      stage = STAGES.includes(out.stage) ? out.stage : hint.stage;
      if (corrected && stage === 'money_lost') stage = hint.stage;
      else if (session.stage === 'money_lost') stage = 'money_lost'; // sticky
      confidence = Math.max(0, Math.min(1, Number(out.confidence) || hint.confidence));
      const llmFacts = cleanFacts(out.facts);
      // Identifiers must come from the user's own words, never from the model.
      const userDigits = new Set(digitsIn(allUser));
      for (const k of ['suspect_phone', 'transaction_id']) if (llmFacts[k] && !userDigits.has(String(llmFacts[k]).replace(/\D/g, ''))) delete llmFacts[k];
      if (llmFacts.suspect_upi && !allUser.toLowerCase().includes(llmFacts.suspect_upi.toLowerCase())) delete llmFacts.suspect_upi;
      if (stage !== 'money_lost' && llmFacts.amount) { llmFacts.amount_demanded = llmFacts.amount; delete llmFacts.amount; }
      facts = mergeFacts(facts, llmFacts);
      reply = guard(out.reply);
      nextQ = out.next_question ? guard(out.next_question) || null : null;
      plan = (Array.isArray(out.plan) ? out.plan : []).filter((p) => p && typeof p === 'object').slice(0, 7)
        .map((p) => ({ step: guard(String(p.step || '')), source_id: typeof p.source_id === 'string' && getChunk(p.source_id) ? p.source_id : null }))
        .filter((p) => p.step);
      // Script guard (a retry would blow the latency budget): if the model drifted into Latin letters for a
      // non-Latin language, keep its decision and speak the vetted template in that language instead.
      scriptFallback = wrongScript(lang, reply);
      if (scriptFallback) reply = '';
      if (wrongScript(lang, nextQ)) { nextQ = null; scriptFallback = true; }
      if (wrongScript(lang, plan.map((p) => p.step).join(' '))) { plan = []; scriptPlan = true; }
      redFlags = (Array.isArray(out.red_flags) ? out.red_flags : []).slice(0, 6).map((x) => String(x).slice(0, 80));
      summaryEn = guard(String(out.summary_en || '')).slice(0, 1500);
      mode = 'llm';
    } catch (e) { llmError = e.message; mode = 'rules'; }
  }

  if (mode === 'rules') {
    verdict = hint.verdict; scamType = hint.scam_type; stage = session.stage === 'money_lost' && !corrected ? 'money_lost' : hint.stage; confidence = hint.confidence;
    const followUp = Boolean(session.stage) && session.stage === stage && stage !== 'unknown';
    const fb = fallbackTurn({ lang, verdict, scamType, stage, missing: missingFacts(facts, stage), redacted: flagged, followUp });
    reply = fb.reply; nextQ = fb.next_question; plan = fb.plan; redFlags = hint.signals; summaryEn = '';
  } else if (!reply || scriptFallback || scriptPlan) {
    // Everything the model said was unsafe, or it answered in the wrong script: use the vetted template.
    const fb = fallbackTurn({ lang, verdict, scamType, stage, missing: missingFacts(facts, stage), redacted: flagged });
    if (!reply) reply = fb.reply;
    if (scriptFallback && !nextQ) nextQ = fb.next_question;
    if (scriptPlan) plan = fb.plan;
  }

  // A retracted loss: the amount is no longer "lost", at most something that was demanded.
  if (corrected && stage !== 'money_lost' && facts.amount) { facts = { ...facts, amount_demanded: facts.amount_demanded ?? facts.amount }; delete facts.amount; }
  if (stage === 'money_lost' && facts.amount_demanded && !facts.amount) facts.amount = facts.amount_demanded;
  // Safety overlay: the 1930 step is never skipped when money is or may be at stake.
  const { t } = pack(lang);
  if ((stage === 'money_lost' || stage === 'ongoing') && !plan.some((p) => /1930|cybercrime\.gov\.in/.test(p.step))) {
    plan.unshift({ step: t.plan.call1930, source_id: null });
  }
  if (stage === 'money_lost' && !/1930/.test(reply)) reply = `${reply} ${t.plan.call1930}`.trim();
  if (flagged && mode === 'llm' && !reply.includes(t.redacted)) reply = `${t.redacted} ${reply}`;

  const missing = missingFacts(facts, stage);
  if (!summaryEn && stage === 'money_lost') summaryEn = allUser.length < 1200 && lang === 'en-IN' ? allUser : '';
  const sourceIds = new Set(plan.map((p) => p.source_id).filter(Boolean));
  const seenUrl = new Set();
  const sources = chunks.filter((c) => sourceIds.has(c.id) || mode === 'rules')
    .filter((c) => !seenUrl.has(c.source_url) && seenUrl.add(c.source_url))
    .map((c) => ({ id: c.id, title: c.title, source_title: c.source_title, url: c.source_url }));
  const drafts = stage === 'money_lost' ? buildDrafts({ facts, scamType, summaryEn }) : null;

  const newHistory = [...history, { role: 'user', content: safeText }, { role: 'assistant', content: [reply, nextQ].filter(Boolean).join(' ') }].slice(-12);
  return {
    mode, llm_error: llmError, llm, lang, lang_name: langName(lang),
    verdict, scam_type: scamType, scam_label: SCAM_TYPES[scamType], confidence, stage,
    red_flags: redFlags, reply, next_question: nextQ, speak: [reply, nextQ].filter(Boolean).join(' '),
    plan, sources, facts, missing, drafts, redacted: flagged,
    session: { history: newHistory, facts, stage, lang },
  };
}
