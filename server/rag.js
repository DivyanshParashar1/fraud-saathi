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
  const q = tokenize(`${text} ${EXPAND[scamType] || ''} ${EXPAND[stage] || ''}`);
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
