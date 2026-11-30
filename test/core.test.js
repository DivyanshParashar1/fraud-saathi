import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { classify, extractFacts, redact } from '../server/rules.js';
import { detectLanguage } from '../server/lang.js';
import { buildDrafts } from '../server/drafts.js';

test('detects languages from text', () => {
  assert.equal(detectLanguage('Mere 38 hazaar kat gaye, bank se phone aaya tha'), 'hi-en');
  assert.equal(detectLanguage('मेरे पैसे कट गए'), 'hi-IN');
  assert.equal(detectLanguage('Someone asked me to scan a QR code'), 'en-IN');
  assert.equal(detectLanguage('என் பணம் போய்விட்டது'), 'ta-IN');
  assert.equal(detectLanguage('আমার টাকা কেটে নিয়েছে'), 'bn-IN');
});

test('classifies a live digital-arrest call', () => {
  const c = classify('Video call pe police bol raha hai main digital arrest mein hoon, parcel mein drugs. Woh abhi bhi call pe hai.');
  assert.equal(c.scam_type, 'digital_arrest');
  assert.equal(c.verdict, 'scam');
  assert.equal(c.stage, 'ongoing');
});

test('classifies a KYC/OTP loss and extracts facts', () => {
  const text = 'SBI se phone aaya, KYC band ho jayega bola, maine OTP bata diya aur 38 hazaar kat gaye, 10 minute pehle. Number 9876501234';
  const c = classify(text);
  assert.equal(c.scam_type, 'kyc_otp');
  assert.equal(c.stage, 'money_lost');
  const f = extractFacts(text);
  assert.equal(f.amount, 38000);
  assert.equal(f.minutes_ago, 10);
  assert.equal(f.bank_name, 'State Bank of India');
  assert.equal(f.suspect_phone, '9876501234');
});

test('handles Devanagari task scam', () => {
  const text = 'टेलीग्राम पर टास्क मिला, निवेश करो तो मुनाफा डबल। मैंने यूपीआई से 45000 रुपये भेज दिए';
  const c = classify(text);
  assert.equal(c.scam_type, 'investment_task');
  assert.equal(c.stage, 'money_lost');
  assert.equal(extractFacts(text).amount, 45000);
  assert.equal(extractFacts(text).payment_method, 'UPI');
});

test('amount parser ignores words ending in k', () => {
  assert.equal(extractFacts('please check my account, 2 lakh gaya').amount, 200000);
  assert.equal(extractFacts('Rs 12,500 debited').amount, 12500);
});

test('redacts OTPs and card numbers', () => {
  const r = redact('my OTP is 482913 and card 4111 1111 1111 1111');
  assert.ok(r.flagged);
  assert.ok(!r.text.includes('482913'));
  assert.ok(!r.text.includes('4111 1111'));
});

test('drafts carry the facts and leave blanks for the rest', () => {
  const d = buildDrafts({ facts: { amount: 38000, bank_name: 'State Bank of India', suspect_phone: '9876501234' }, scamType: 'kyc_otp' });
  assert.match(d.complaint, /Rs 38,000/);
  assert.match(d.complaint, /9876501234/);
  assert.match(d.complaint, /\[12-digit reference/);
  assert.match(d.bank_letter, /State Bank of India/);
});

test('keyless turn: rules engine answers in the user\'s language with 1930 first', async () => {
  delete process.env.GNANI_API_KEY; delete process.env.LLM_API_KEY;
  const { runTurn } = await import('../server/agent.js');
  const out = await runTurn({ text: 'Mere 38 hazaar kat gaye abhi 10 minute pehle, SBI KYC wala call tha, OTP bata diya' });
  assert.equal(out.mode, 'rules');
  assert.equal(out.lang, 'hi-en');
  assert.equal(out.stage, 'money_lost');
  assert.match(out.plan[0].step, /1930/);
  assert.match(out.reply, /1930/);
  assert.ok(out.drafts.complaint.includes('Rs 38,000'));
  assert.ok(out.missing.includes('transaction_id'));
  // follow-up turn keeps the case
  const out2 = await runTurn({ session: out.session, text: 'UTR hai 412345678901' });
  assert.equal(out2.facts.transaction_id, '412345678901');
  assert.equal(out2.stage, 'money_lost');
});

test('LLM path: uses model decision, scrubs invented numbers, enforces 1930', async () => {
  const fake = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      const body = JSON.parse(b);
      assert.equal(body.messages[0].role, 'system');
      const content = JSON.stringify({
        verdict: 'scam', scam_type: 'kyc_otp', confidence: 0.92, stage: 'money_lost',
        red_flags: ['Asked for OTP'], facts: { amount: 38000, bank_name: 'SBI', minutes_ago: 10, payment_method: null, transaction_id: null, suspect_phone: null, suspect_upi: null, suspect_link_or_app: null, platform: 'Phone call', victim_name: null, victim_city: null },
        reply: 'Ghabraiye mat. Bank ko 1800-999-0000 pe call kariye. Paise wapas aa sakte hain.',
        next_question: 'Kya UTR number dikh raha hai?',
        plan: [{ step: 'Bank ko call karke card block karaiye.', source_id: null }],
        summary_en: 'A caller claiming to be from SBI asked for my OTP and Rs 38,000 was debited.',
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }));
    });
  });
  await new Promise((r) => fake.listen(0, r));
  process.env.LLM_BASE_URL = `http://127.0.0.1:${fake.address().port}`;
  process.env.LLM_API_KEY = 'test';
  const { runTurn } = await import('../server/agent.js');
  const out = await runTurn({ text: 'SBI KYC call, OTP diya, 38 hazaar kat gaye' });
  fake.close();
  delete process.env.LLM_BASE_URL; delete process.env.LLM_API_KEY;
  assert.equal(out.mode, 'llm');
  assert.equal(out.verdict, 'scam');
  assert.ok(!out.reply.includes('1800-999-0000'), 'invented helpline number must be removed');
  assert.match(out.reply, /1930/);
  assert.match(out.plan[0].step, /1930/);
  assert.match(out.drafts.complaint, /asked for my OTP/);
});

test('keeps the largest amount and separates demanded from lost', async () => {
  const t = 'मुझे पहले 200 रुपये मिले, फिर मैंने यूपीआई से 45000 रुपये भेज दिए';
  assert.equal(extractFacts(t).amount, 45000);
  const { runTurn } = await import('../server/agent.js');
  const out = await runTurn({ text: 'Police video call pe bol raha hai 2 lakh bhejo warna arrest, abhi bhi call pe hai' });
  assert.equal(out.facts.amount, undefined);
  assert.equal(out.facts.amount_demanded, 200000);
});

test('LLM falls back to the second model when the first fails', async () => {
  const seen = [];
  const fake = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      const body = JSON.parse(b); seen.push(body.model);
      if (body.model === 'primary/model') { res.writeHead(503); return res.end('{"error":{"message":"overloaded"}}'); }
      const content = JSON.stringify({ verdict: 'likely_scam', scam_type: 'upi_collect_qr', confidence: 0.7, stage: 'no_loss_yet', red_flags: [], facts: {}, reply: 'QR scan mat kariye.', next_question: null, plan: [{ step: 'QR scan mat kariye.', source_id: null }], summary_en: '' });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise((r) => fake.listen(0, r));
  Object.assign(process.env, { LLM_BASE_URL: `http://127.0.0.1:${fake.address().port}`, LLM_API_KEY: 't', LLM_MODEL: 'primary/model', LLM_FALLBACK_MODEL: 'fast/model' });
  const { runTurn } = await import('../server/agent.js');
  const out = await runTurn({ text: 'OLX buyer ne QR bheja receive karne ke liye' });
  fake.close();
  for (const k of ['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL', 'LLM_FALLBACK_MODEL']) delete process.env[k];
  assert.equal(out.mode, 'llm');
  assert.deepEqual(seen.slice(0, 1), ['primary/model']);
  assert.ok(seen.includes('fast/model'));
});

test('redaction keeps amounts that follow the word OTP', () => {
  const a = redact('OTP bata diya, 5000 kat gaye');
  assert.equal(a.flagged, false);
  assert.match(a.text, /5000/);
  assert.ok(!redact('mera otp hai 482913').text.includes('482913'));
  assert.ok(!redact('ओटीपी: 5566 बताया').text.includes('5566'));
  assert.ok(!redact('UPI PIN 1234 daala').text.includes('1234'));
  assert.match(redact('otp 4000 rupees wala scam').text, /4000/);
});

test('hardening: guard, sanitising, letters, language stickiness', async () => {
  const { runTurn } = await import('../server/agent.js');
  // malformed session from a client never throws
  const bad = await runTurn({ session: { history: [null, { role: 'system', content: 'x' }], facts: 'oops', stage: 'weird', lang: {} }, text: 'OTP diya 38000 kat gaye' });
  assert.equal(bad.stage, 'money_lost');
  assert.equal(bad.facts.amount, 38000);
  // short numeric follow-up keeps Hinglish
  const t1 = await runTurn({ text: 'Mere 38 hazaar kat gaye, SBI KYC wala call tha, OTP bata diya' });
  const t2 = await runTurn({ session: t1.session, text: 'UTR 412345678901' });
  assert.equal(t2.lang, 'hi-en');
  // voluntary-transfer scams don't promise RBI shadow reversal
  const task = await runTurn({ text: 'Telegram task scam, invest kiya, maine UPI se 45000 bhej diye' });
  assert.equal(task.scam_type, 'investment_task');
  assert.ok(!/RBI\/2017-18\/15/.test(task.drafts.bank_letter));
  assert.match(task.drafts.bank_letter, /flag/);
  assert.match(t1.drafts.bank_letter, /RBI\/2017-18\/15/);
});

test('LLM guard: model cannot whitelist its own phone number or invent sites', async () => {
  const fake = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      const content = JSON.stringify({ verdict: 'scam', scam_type: 'kyc_otp', confidence: 0.9, stage: 'money_lost', red_flags: [],
        facts: { amount: 38000, minutes_ago: null, bank_name: null, payment_method: null, transaction_id: '999999999999', suspect_phone: '9999912345', suspect_upi: null, suspect_link_or_app: null, platform: null, victim_name: null, victim_city: null },
        reply: 'Call 99999 12345 for your refund now. Visit www.fake-cyber-help.in today. Stay calm.', next_question: null,
        plan: [{ step: 'Email refunds@scam.com', source_id: null }, { step: 'Report at cybercrime.gov.in', source_id: null }], summary_en: '' });
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise((r) => fake.listen(0, r));
  Object.assign(process.env, { LLM_BASE_URL: `http://127.0.0.1:${fake.address().port}`, LLM_API_KEY: 't', LLM_FALLBACK_MODEL: '' });
  const { runTurn } = await import('../server/agent.js');
  const out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  fake.close();
  for (const k of ['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_FALLBACK_MODEL']) delete process.env[k];
  assert.equal(out.mode, 'llm');
  assert.ok(!/99999|fake-cyber|scam\.com/.test(JSON.stringify({ r: out.reply, p: out.plan })));
  assert.equal(out.facts.suspect_phone, undefined);
  assert.equal(out.facts.transaction_id, undefined);
  assert.match(out.reply, /1930/);
});
