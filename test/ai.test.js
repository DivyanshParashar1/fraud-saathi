// LLM-path tests against a fake OpenAI-compatible server (no network, no keys).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { detectLanguage as detectLang } from '../server/lang.js';

for (const k of ['GNANI_API_KEY', 'OPENROUTER_API_KEY', 'LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL', 'LLM_FALLBACK_MODEL']) delete process.env[k];

const turn = (o = {}) => JSON.stringify({
  verdict: 'scam', scam_type: 'kyc_otp', confidence: 0.9, stage: 'money_lost', red_flags: [],
  facts: { amount: 38000, minutes_ago: null, bank_name: null, payment_method: null, transaction_id: null, suspect_phone: null, suspect_upi: null, suspect_link_or_app: null, platform: null, victim_name: null, victim_city: null },
  reply: 'Ghabraiye mat. 1930 pe call kariye.', next_question: null, plan: [{ step: 'Call 1930 now.', source_id: null }], summary_en: '', ...o,
});

// handler(body, res, req) -> respond; returns {url, close, seen}
async function fakeLLM(handler, env = {}) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { const body = JSON.parse(b); seen.push(body); handler(body, res); });
  });
  await new Promise((r) => srv.listen(0, r));
  Object.assign(process.env, { LLM_BASE_URL: `http://127.0.0.1:${srv.address().port}`, LLM_API_KEY: 't', ...env });
  return { seen, close: () => { srv.closeAllConnections?.(); srv.close(); for (const k of ['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL', 'LLM_FALLBACK_MODEL', 'LLM_BUDGET_MS', 'LLM_TIMEOUT_MS']) delete process.env[k]; } };
}
const ok = (res, content, extra = {}) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { completion_tokens: 120, completion_tokens_details: { reasoning_tokens: 7 } }, ...extra })); };

test('runTurn exposes llm meta and treats finish=length as a failure', async () => {
  const { runTurn } = await import('../server/agent.js');
  let f = await fakeLLM((b, res) => ok(res, turn()), { LLM_FALLBACK_MODEL: '' });
  let out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  f.close();
  assert.equal(out.mode, 'llm', out.llm_error);
  assert.equal(out.llm.reasoning_tokens, 7);
  assert.equal(out.llm.completion_tokens, 120);
  assert.equal(out.llm.finish, 'stop');
  assert.equal(typeof out.llm.ms, 'number');
  assert.ok(!JSON.stringify(out.llm).includes('Bearer'));

  f = await fakeLLM((b, res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: '{"verdict":"sc' }, finish_reason: 'length' }] })); }, { LLM_FALLBACK_MODEL: '' });
  out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  f.close();
  assert.equal(out.mode, 'rules');
  assert.match(out.llm_error, /truncated/);
});

test('one latency budget spans primary and fallback', async () => {
  const { runTurn } = await import('../server/agent.js');
  // primary hangs, fallback answers: primary is capped to leave room for the fallback
  let f = await fakeLLM((b, res) => { if (b.model === 'slow/primary') return; ok(res, turn()); }, { LLM_MODEL: 'slow/primary', LLM_FALLBACK_MODEL: 'fast/fb', LLM_BUDGET_MS: '10000' });
  let t0 = Date.now();
  let out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  f.close();
  assert.equal(out.mode, 'llm');
  assert.equal(out.llm.model, 'fast/fb');
  // the primary is cut off at ~6 s of the 10 s budget, leaving the fallback >= 4 s
  assert.ok(Date.now() - t0 >= 5800 && Date.now() - t0 < 7500, `took ${Date.now() - t0}ms`);

  // both hang: whole turn stays within the budget, then rules answer
  f = await fakeLLM(() => {}, { LLM_MODEL: 'slow/a', LLM_FALLBACK_MODEL: 'slow/b', LLM_BUDGET_MS: '4000' });
  t0 = Date.now();
  out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  f.close();
  const took = Date.now() - t0;
  assert.equal(out.mode, 'rules');
  assert.ok(took < 4600, `took ${took}ms, expected within the 4000ms budget`);
  assert.equal(out.stage, 'money_lost');
});

test('request-shape retries respect the deadline', async () => {
  const { runTurn } = await import('../server/agent.js');
  // every shape is rejected with 400 after a 1.5 s delay; 3 shapes would take 4.5 s but the budget is 3 s
  const f = await fakeLLM((b, res) => setTimeout(() => { res.writeHead(400, { 'Content-Type': 'application/json' }); res.end('{"error":{"message":"bad shape"}}'); }, 1500), { LLM_FALLBACK_MODEL: '', LLM_BUDGET_MS: '3000' });
  const t0 = Date.now();
  const out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  f.close();
  assert.equal(out.mode, 'rules');
  assert.ok(Date.now() - t0 < 3600, `took ${Date.now() - t0}ms`);
});

test('guard drops invented legal citations and recovery promises, keeps ones from the KB', async () => {
  const { runTurn } = await import('../server/agent.js');
  const bad = 'Aapko Section 66D ke tahat protection milega. Paise 24 hours mein wapas aa jayenge. Your money will be refunded. We guarantee recovery. IT Act lagega. धारा 420 लगेगी. पैसे वापस मिल जाएंगे. Bank ko turant call kariye.';
  const f = await fakeLLM((b, res) => ok(res, turn({ reply: bad, plan: [{ step: 'Money will be recovered within 5 days.', source_id: null }, { step: 'Call 1930 now.', source_id: null }] })), { LLM_FALLBACK_MODEL: '' });
  const out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  f.close();
  assert.equal(out.mode, 'llm');
  const all = JSON.stringify({ r: out.reply, p: out.plan });
  assert.ok(!/Section 66D|IT Act|guarantee|will be refunded|will be recovered|धारा|वापस मिल|within 5 days/i.test(all), all);
  assert.match(out.reply, /Bank ko turant call/);
  assert.match(out.reply, /1930/);
});

test('guard keeps a time limit that a retrieved chunk states', async () => {
  const { getChunk, retrieve } = await import('../server/rag.js');
  const chunks = retrieve({ text: 'otp diya 38000 kat gaye', scamType: 'kyc_otp', stage: 'money_lost', k: 8 });
  const hit = chunks.map((c) => c.text.match(/within\s+\d+\s*(?:working\s+)?days?/i)).find(Boolean);
  assert.ok(hit, 'KB should contain a "within N days" rule for money_lost');
  const f = await fakeLLM((b, res) => ok(res, turn({ reply: `Bank ko batayiye ${hit[0]} liability limited hoti hai.` })), { LLM_FALLBACK_MODEL: '' });
  const { runTurn } = await import('../server/agent.js');
  const out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  f.close();
  assert.ok(out.reply.includes(hit[0]), out.reply);
});

test('system prompt does not anchor on a single-keyword rule hint', async () => {
  const { systemPrompt } = await import('../server/agent.js');
  const { classify } = await import('../server/rules.js');
  const weak = classify('mere bank se police ka message aaya');
  const p = systemPrompt('hi-en', [], weak);
  assert.match(p, /weak signal/);
  assert.match(p, /often false positive/);
  assert.ok(!/verdict=(scam|likely_scam)/.test(p), 'weak hint must not pass a verdict');
  const strong = classify('police ne video call kiya aur digital arrest bola, abhi call pe hai, 50000 bhej diye');
  assert.match(systemPrompt('hi-en', [], strong), /verdict=scam, scam_type=digital_arrest/);
});

test('hint stage follows the current turn, not turn 1', async () => {
  const { runTurn } = await import('../server/agent.js');
  const t1 = await runTurn({ text: 'Police video call pe bol raha hai arrest karenge, abhi bhi call pe hai' });
  assert.equal(t1.stage, 'ongoing');
  const t2 = await runTurn({ session: t1.session, text: 'maine police ka call kaat diya, paisa nahi diya, ye scam tha' });
  assert.notEqual(t2.stage, 'ongoing');
});

test('retrieval: regional-language queries find the right scam chunks without the rules hint', async () => {
  const { retrieve } = await import('../server/rag.js');
  const top = (text, type) => retrieve({ text, scamType: 'general', stage: 'unknown', k: 8 }).filter((c) => (c.scam_types || []).includes(type));
  // Tamil: police on a video call threatening arrest over a parcel
  assert.ok(top('போலீஸ் வீடியோ கால் மூலம் கைது செய்வதாக மிரட்டினர், பார்சலில் போதைப்பொருள் இருக்கிறது என்றனர்', 'digital_arrest').length > 0, 'Tamil digital arrest');
  // Bengali: video call, intimate video, blackmail for money
  assert.ok(top('ভিডিও কলে আমার ছবি ভাইরাল করার হুমকি দিয়ে ব্ল্যাকমেইল করছে, টাকা চাইছে', 'sextortion').length > 0, 'Bengali sextortion');
  // Marathi + Hinglish spot checks
  assert.ok(top('पोलीस असल्याचे सांगून व्हिडिओ कॉलवर अटक करण्याची धमकी दिली', 'digital_arrest').length > 0, 'Marathi digital arrest');
  assert.ok(top('bijli bill ka message aaya, connection kat jayega bola', 'electricity_bill').length > 0, 'Hinglish electricity');
});

test('stage can be downgraded only when the user clearly retracts the loss', async () => {
  const { runTurn, isCorrection } = await import('../server/agent.js');
  for (const s of ['galti se bola, paise nahi gaye', 'Sorry, paise nahi gaye', 'no money was taken', 'koi paisa nahi gaya', 'मैंने गलती से बोल दिया, पैसे नहीं गए', 'I made a mistake, nothing was debited']) assert.ok(isCorrection(s), s);
  for (const s of ['paise kat gaye', 'UTR 412345678901', 'haan SBI se', 'mujhe ek call aaya']) assert.ok(!isCorrection(s), s);

  const t1 = await runTurn({ text: 'Mere 38 hazaar kat gaye, SBI KYC wala call tha, OTP bata diya' });
  assert.equal(t1.stage, 'money_lost');
  assert.ok(t1.drafts);
  // an unrelated follow-up stays sticky
  const keep = await runTurn({ session: t1.session, text: 'haan SBI se' });
  assert.equal(keep.stage, 'money_lost');
  // clear retraction downgrades, clears the lost amount and drops the drafts
  const t2 = await runTurn({ session: t1.session, text: 'galti se bol diya, koi paisa nahi gaya, sirf call aaya tha' });
  assert.notEqual(t2.stage, 'money_lost');
  assert.equal(t2.facts.amount, undefined);
  assert.equal(t2.facts.amount_demanded, 38000);
  assert.equal(t2.drafts, null);
  assert.equal(t2.session.stage, t2.stage);
});

test('Latin-letter (Hinglish) reply to Devanagari Hindi input falls back to the Hindi template, keeping the LLM decision', async () => {
  const { runTurn } = await import('../server/agent.js');
  const f = await fakeLLM((b, res) => ok(res, turn({ stage: 'ongoing', reply: 'Ghabrayein mat, yeh ek scam hai. Turant call kaat dein.', next_question: 'Kya aap abhi call par hain?', plan: [{ step: 'Call kaat dein aur 1930 par report karein.', source_id: null }] })), { LLM_FALLBACK_MODEL: '' });
  const out = await runTurn({ text: 'मुझे सीबीआई अधिकारी का वीडियो कॉल आया है, कह रहे हैं आप पर वारंट है, अभी भी कॉल पर हैं' });
  const prompt = f.seen[0].messages[0].content;
  f.close();
  assert.match(prompt, /Devanagari script only/);
  assert.equal(out.mode, 'llm');
  assert.equal(out.stage, 'ongoing');
  assert.equal(out.verdict, 'scam');
  assert.equal(detectLanguageOf(out.reply), 'hi-IN');
  assert.ok(!/[A-Za-z]{4,}/.test(out.reply.replace(/cybercrime\.gov\.in|Sanchar Saathi|Chakshu/g, '')), out.reply);
  assert.ok(out.plan.every((p) => !/Call kaat/.test(p.step)));
  assert.match(out.reply, /1930/);
});

test('a proper Devanagari Hindi reply is kept as the model wrote it', async () => {
  const { runTurn } = await import('../server/agent.js');
  const f = await fakeLLM((b, res) => ok(res, turn({ reply: 'घबराइए मत। अभी 1930 पर कॉल कीजिए और बैंक को बताइए।' })), { LLM_FALLBACK_MODEL: '' });
  const out = await runTurn({ text: 'मैंने ओटीपी बता दिया और 38000 रुपये कट गए' });
  f.close();
  assert.match(out.reply, /^घबराइए मत/);
});
const detectLanguageOf = detectLang;

test('default models: lite primary, 3.5 flash-lite fallback', async () => {
  const f = await fakeLLM((b, res) => ok(res, turn()), {});
  const { chat } = await import('../server/llm.js');
  await chat([{ role: 'user', content: 'x' }]);
  f.close();
  assert.equal(f.seen[0].model, 'google/gemini-3.1-flash-lite');
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../server/llm.js', import.meta.url), 'utf8'), /\?\? 'google\/gemini-3\.5-flash-lite'/);
});
