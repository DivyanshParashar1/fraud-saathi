// HTTP-layer tests: the real server on an ephemeral port, keyless (no Gnani / OpenRouter / LLM env).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

for (const k of Object.keys(process.env)) if (/^(GNANI_|OPENROUTER_|LLM_)/.test(k)) delete process.env[k];
const { server } = await import('../server/index.js');

let base;
before(async () => { await new Promise((r) => server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.closeAllConnections?.(); server.close(); });

const post = (p, body, headers = { 'Content-Type': 'application/json' }) => fetch(base + p, { method: 'POST', headers, body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body) });

test('GET /api/status reports missing keys', async () => {
  const r = await fetch(`${base}/api/status`);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.ok, true);
  assert.match(j.llm, /key not set/);
  assert.match(j.stt, /not set/);
  assert.ok(j.kb_chunks > 0);
});

test('GET / serves html; unknown /api/x is 404; bad percent-encoding is 400 and the server survives', async () => {
  const r = await fetch(`${base}/`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.equal((await fetch(`${base}/api/nope`)).status, 404);
  assert.equal((await fetch(`${base}/%zz`)).status, 400);
  assert.equal((await fetch(`${base}/api/status`)).status, 200);
});

test('POST /api/turn: valid, bad JSON, empty text', async () => {
  const ok = await post('/api/turn', { text: 'Mere 38 hazaar kat gaye, SBI KYC wala call tha, OTP bata diya' });
  assert.equal(ok.status, 200);
  const j = await ok.json();
  assert.equal(j.verdict, 'scam');
  assert.equal(j.stage, 'money_lost');
  assert.equal(j.mode, 'rules');
  assert.equal((await post('/api/turn', '{not json')).status, 400);
  assert.equal((await post('/api/turn', '[1,2]')).status, 400);
  assert.equal((await post('/api/turn', { text: '   ' })).status, 400);
});

test('oversized body gets a real 413 with Connection: close', async () => {
  const r = await post('/api/turn', JSON.stringify({ text: 'x'.repeat(300 * 1024) }));
  assert.equal(r.status, 413);
  assert.equal(r.headers.get('connection'), 'close');
  assert.match((await r.json()).error, /too large/i);
  assert.equal((await fetch(`${base}/api/status`)).status, 200);
});

test('speech endpoints answer 503 NO_KEY when keyless', async () => {
  for (const p of ['/api/stt', '/api/tts']) {
    const r = await post(p, p === '/api/tts' ? { text: 'namaste' } : Buffer.alloc(2000), p === '/api/tts' ? undefined : { 'Content-Type': 'audio/wav' });
    assert.equal(r.status, 503, p);
    assert.equal((await r.json()).code, 'NO_KEY');
  }
});
