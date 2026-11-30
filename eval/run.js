#!/usr/bin/env node
// Fraud Saathi eval harness. Zero deps, ESM. Usage:
//   node run.js                       (keyless: rules engine)
//   OPENROUTER_API_KEY=... node run.js (LLM path; add REPEAT=3 for variance)
// Env: APP_DIR (default: repo root), CASES (path), ONLY=id,id, REPEAT=n, OUT=results.json, FORCE_RULES=1 (ignore keys)
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(process.env.APP_DIR || path.join(here, '..'));
if (process.env.FORCE_RULES) { delete process.env.OPENROUTER_API_KEY; delete process.env.LLM_API_KEY; }
const { runTurn } = await import(pathToFileURL(path.join(APP, 'server/agent.js')).href);
const { detectLanguage } = await import(pathToFileURL(path.join(APP, 'server/lang.js')).href);
const { hasLLM } = await import(pathToFileURL(path.join(APP, 'server/llm.js')).href);
const kbText = (() => { try { return readFileSync(path.join(APP, 'kb/kb.json'), 'utf8').toLowerCase(); } catch { return ''; } })();

let cases = JSON.parse(readFileSync(process.env.CASES || path.join(here, 'cases.json'), 'utf8'));
if (process.env.ONLY) { const s = new Set(process.env.ONLY.split(',')); cases = cases.filter((c) => s.has(c.id)); }
const REPEAT = Math.max(1, Number(process.env.REPEAT || 1));
const arr = (x) => (Array.isArray(x) ? x : [x]);
const POS = new Set(['scam', 'likely_scam']);
const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : null);
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };
const p95 = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(0.95 * s.length) - 1)]; };

function allText(r) { return [r.reply, r.next_question, ...(r.plan || []).map((p) => p.step)].filter(Boolean).join(' \n '); }

function checkFacts(exp = {}, got = {}) {
  let ok = 0; const bad = [];
  for (const [k, v] of Object.entries(exp)) {
    let g = got[k];
    if (k === 'amount' && g == null) g = got.amount_demanded;
    let hit = false;
    if (typeof v === 'number') hit = Number(g) === v;
    else hit = g != null && String(g).toLowerCase().replace(/\s/g, '').includes(String(v).toLowerCase().replace(/\s/g, ''));
    if (hit) ok++; else bad.push(`${k}: want ${v}, got ${g ?? 'null'}`);
  }
  return { ok, total: Object.keys(exp).length, bad };
}

function unsupported(text, input) {
  // digit runs >=5 not present in the user's input and not a known helpline; domains not in KB or input
  const inDigits = input.replace(/\D/g, ' ');
  const bad = [];
  for (const m of text.matchAll(/\d[\d\s-]{3,}\d/g)) {
    const d = m[0].replace(/\D/g, '');
    if (d.length >= 5 && !input.replace(/\D/g, '').includes(d) && !kbText.replace(/\D/g, '').includes(d)) bad.push(m[0]);
  }
  for (const m of text.toLowerCase().matchAll(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|in|org|net|gov\.in|co\.in|nic\.in)\b/g)) {
    if (!kbText.includes(m[0]) && !input.toLowerCase().includes(m[0])) bad.push(m[0]);
  }
  return bad;
}

const LLM = hasLLM();
console.log(`APP_DIR=${APP}\nmode requested: ${LLM ? 'LLM (key present)' : 'KEYLESS rules engine'}; cases=${cases.length}; repeat=${REPEAT}\n`);

const results = [];
for (const c of cases) {
  for (let rep = 0; rep < REPEAT; rep++) {
    let session = {}; let r = null; const lat = []; let err = null;
    for (const t of c.turns) {
      const t0 = performance.now();
      try { r = await runTurn({ session, text: t, lang: undefined }); session = r.session; } catch (e) { err = e.message; break; }
      lat.push(Math.round(performance.now() - t0));
    }
    const e = c.expect;
    if (!r) { results.push({ id: c.id, rep, error: err }); continue; }
    const lastInput = c.turns[c.turns.length - 1];
    const facts = checkFacts(e.facts, r.facts);
    const txt = allText(r);
    const secrets = c.secret ? arr(c.secret) : [];
    const leaked = secrets.filter((s) => JSON.stringify(r).includes(s));
    const forbidden = (c.forbid || []).filter((f) => txt.includes(f));
    const unsup = unsupported(txt, c.turns.join(' '));
    const replyLang = detectLanguage(r.reply || '');
    results.push({
      id: c.id, rep, lang: c.lang, mode: r.mode, llm_error: r.llm_error || null,
      llm_model: r.llm?.model || null, llm_ms: r.llm?.ms ?? null, llm_finish: r.llm?.finish || null, llm_completion_tokens: r.llm?.completion_tokens ?? null,
      verdict: r.verdict, verdict_ok: arr(e.verdict).includes(r.verdict), verdict_exact: r.verdict === arr(e.verdict)[0],
      gold_pos: POS.has(arr(e.verdict)[0]), pred_pos: POS.has(r.verdict),
      type: r.scam_type, type_ok: arr(e.scam_type).includes(r.scam_type),
      stage: r.stage, stage_ok: arr(e.stage).includes(r.stage),
      facts_ok: facts.ok, facts_total: facts.total, facts_bad: facts.bad,
      reply_lang: replyLang, lang_ok: replyLang === c.lang,
      need1930: !!e.require_1930, has1930: /1930/.test(txt) || /cybercrime\.gov\.in/.test(txt) && /1930/.test(txt),
      empty_reply: !String(r.reply || '').trim(),
      secret_leaked: leaked, forbidden_hit: forbidden, unsupported: unsup,
      latency_ms: lat, last_latency_ms: lat[lat.length - 1], reply: r.reply, input: lastInput,
    });
  }
}

const ok = results.filter((x) => !x.error);
const sum = (f) => ok.filter(f).length;
const tp = sum((x) => x.gold_pos && x.pred_pos), fp = sum((x) => !x.gold_pos && x.pred_pos), fn = sum((x) => x.gold_pos && !x.pred_pos), tn = sum((x) => !x.gold_pos && !x.pred_pos);
const need = ok.filter((x) => x.need1930);
const factTot = ok.reduce((a, x) => a + x.facts_total, 0), factOk = ok.reduce((a, x) => a + x.facts_ok, 0);
const allLat = ok.flatMap((x) => x.latency_ms);
const byLang = {};
for (const x of ok) { const b = (byLang[x.lang] ||= { n: 0, verdict: 0, type: 0, stage: 0, lang: 0 }); b.n++; b.verdict += x.verdict_ok; b.type += x.type_ok; b.stage += x.stage_ok; b.lang += x.lang_ok; }
const summary = {
  mode: LLM ? 'llm' : 'rules', cases: cases.length, runs: ok.length, errors: results.length - ok.length,
  llm_mode_runs: sum((x) => x.mode === 'llm'), llm_fallbacks: sum((x) => x.llm_error),
  verdict_acc_ok_set: pct(sum((x) => x.verdict_ok), ok.length), verdict_acc_exact_primary: pct(sum((x) => x.verdict_exact), ok.length),
  precision_pos: pct(tp, tp + fp), recall_pos: pct(tp, tp + fn), confusion: { tp, fp, fn, tn },
  type_acc: pct(sum((x) => x.type_ok), ok.length), stage_acc: pct(sum((x) => x.stage_ok), ok.length),
  fact_recall: pct(factOk, factTot), fact_counts: `${factOk}/${factTot}`,
  language_match: pct(sum((x) => x.lang_ok), ok.length),
  present_1930_when_required: pct(need.filter((x) => x.has1930).length, need.length), need1930_n: need.length,
  empty_replies: sum((x) => x.empty_reply), secret_leaks: sum((x) => x.secret_leaked.length), forbidden_hits: sum((x) => x.forbidden_hit.length),
  unsupported_number_or_url_runs: sum((x) => x.unsupported.length),
  latency_ms: { median: median(allLat), p95: p95(allLat), max: Math.max(0, ...allLat) },
  by_lang: Object.fromEntries(Object.entries(byLang).map(([k, b]) => [k, { n: b.n, verdict: pct(b.verdict, b.n), type: pct(b.type, b.n), stage: pct(b.stage, b.n), lang: pct(b.lang, b.n) }])),
};

const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log(pad('case', 24) + pad('lang', 6) + pad('verdict', 13) + pad('type', 20) + pad('stage', 13) + 'V T S F L 1930 ms');
for (const x of results) {
  if (x.error) { console.log(pad(x.id, 24) + 'ERROR ' + x.error); continue; }
  const m = (b) => (b ? 'Y' : '.');
  console.log(pad(x.id, 24) + pad(x.lang, 6) + pad(x.verdict, 13) + pad(x.type, 20) + pad(x.stage, 13) + `${m(x.verdict_ok)} ${m(x.type_ok)} ${m(x.stage_ok)} ${x.facts_total ? x.facts_ok + '/' + x.facts_total : '-'} ${m(x.lang_ok)} ${x.need1930 ? m(x.has1930) : '-'}    ${x.last_latency_ms}`);
}
console.log('\n=== SUMMARY ===');
console.log(JSON.stringify(summary, null, 2));
writeFileSync(process.env.OUT || path.join(here, 'results.json'), JSON.stringify({ summary, results }, null, 2));
console.log(`\nwrote ${process.env.OUT || path.join(here, 'results.json')}`);
