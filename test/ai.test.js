// LLM-path tests against a fake OpenAI-compatible server (no network, no keys).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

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
  assert.equal(out.mode, 'llm');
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
  let f = await fakeLLM((b, res) => { if (b.model === 'slow/primary') return; ok(res, turn()); }, { LLM_MODEL: 'slow/primary', LLM_FALLBACK_MODEL: 'fast/fb', LLM_BUDGET_MS: '6000' });
  let t0 = Date.now();
  let out = await runTurn({ text: 'OTP diya, 38000 kat gaye' });
  f.close();
  assert.equal(out.mode, 'llm');
  assert.equal(out.llm.model, 'fast/fb');
  assert.ok(Date.now() - t0 < 6500, `took ${Date.now() - t0}ms`);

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
