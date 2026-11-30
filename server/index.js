// Fraud Saathi server. Zero dependencies: Node 22 built-ins only, so `docker compose up` never fails on installs.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stt, tts, hasSpeech } from './gnani.js';
import { hasLLM, llmModel } from './llm.js';
import { runTurn } from './agent.js';
import { loadKB, kbSize } from './rag.js';
import { normaliseDetected, ttsLang, langName } from './lang.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(here, '..', 'public');
const PORT = Number(process.env.PORT || 3000);
const MAX_AUDIO = 6 * 1024 * 1024;
const MAX_JSON = 256 * 1024;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };

// Tiny per-IP rate limit so a public demo link can't burn the API quota.
// Only trust X-Forwarded-For when deployed behind a known proxy (TRUST_PROXY=1).
const hits = new Map();
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some((t) => now - t < 60000)) hits.delete(k); }, 60000).unref();
function limited(req, max = 40, windowMs = 60000) {
  const fwd = process.env.TRUST_PROXY === '1' ? req.headers['x-forwarded-for']?.split(',')[0].trim() : null;
  const ip = fwd || req.socket.remoteAddress || 'x';
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter((t) => now - t < windowMs);
  arr.push(now); hits.set(ip, arr);
  return arr.length > max;
}

function send(res, code, body, headers = {}) {
  const isBuf = Buffer.isBuffer(body);
  res.writeHead(code, { 'Content-Type': isBuf ? 'application/octet-stream' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(isBuf ? body : JSON.stringify(body));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0; let over = false;
    // On overflow keep draining (and discarding) so the client can still read our 413; the socket is closed after the reply.
    req.on('data', (c) => { if (over) return; size += c.length; if (size > limit) { over = true; chunks.length = 0; reject(Object.assign(new Error('Body too large'), { status: 413 })); } else chunks.push(c); });
    req.on('end', () => { if (!over) resolve(Buffer.concat(chunks)); });
    req.on('error', reject);
  });
}

function parseBody(buf) {
  let v;
  try { v = JSON.parse(buf.toString('utf8') || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Object.assign(new Error('Expected a JSON object'), { status: 400 });
  return v;
}

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  let p;
  try { p = decodeURIComponent(url.pathname); } catch { return send(res, 400, { error: 'bad path' }); }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'forbidden' });
  try {
    const s = await stat(file);
    if (!s.isFile()) throw new Error('nf');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(200, { 'Content-Type': TYPES['.html'] });
    res.end(await readFile(path.join(PUBLIC, 'index.html')));
  }
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  try {
    if (url.pathname === '/api/status' && req.method === 'GET') {
      return send(res, 200, {
        ok: true,
        stt: hasSpeech() ? 'gnani-prisma-v3.0' : 'browser (GNANI_API_KEY not set)',
        llm: hasLLM() ? llmModel() : 'rules engine (key not set)',
        tts: hasSpeech() ? (process.env.TTS_MODEL || 'timbre-v3.0') : 'browser (GNANI_API_KEY not set)',
        auto_language: hasSpeech(),
        kb_chunks: kbSize(),
      });
    }

    if (url.pathname === '/api/stt' && req.method === 'POST') {
      if (limited(req)) return send(res, 429, { error: 'Too many requests, wait a minute.' });
      if (!hasSpeech()) return send(res, 503, { error: 'key not set', code: 'NO_KEY' });
      const audio = await readBody(req, MAX_AUDIO);
      if (audio.length < 1000) return send(res, 400, { error: 'No audio received' });
      const r = await stt(audio, req.headers['content-type'] || 'audio/wav');
      const lang = normaliseDetected(r.detected_language_code, r.transcript);
      return send(res, 200, { transcript: r.transcript, detected: r.detected_language_code, lang, lang_name: langName(lang), latency: r.latency });
    }

    if (url.pathname === '/api/turn' && req.method === 'POST') {
      if (limited(req)) return send(res, 429, { error: 'Too many requests, wait a minute.' });
      const body = parseBody(await readBody(req, MAX_JSON));
      const text = String(body.text || '').slice(0, 2000).trim();
      if (!text) return send(res, 400, { error: 'Say or type what happened.' });
      const out = await runTurn({ session: body.session, text, lang: typeof body.lang === 'string' ? body.lang : undefined });
      return send(res, 200, out);
    }

    if (url.pathname === '/api/tts' && req.method === 'POST') {
      if (limited(req, 60)) return send(res, 429, { error: 'Too many requests' });
      if (!hasSpeech()) return send(res, 503, { error: 'key not set', code: 'NO_KEY' });
      const body = parseBody(await readBody(req, MAX_JSON));
      const text = String(body.text || '').slice(0, 1500);
      if (!text) return send(res, 400, { error: 'No text' });
      const r = await tts(text, ttsLang(body.lang || 'hi-IN'));
      return send(res, 200, r.audio, { 'Content-Type': r.mime });
    }

    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'not found' });
    return await serveStatic(req, res);
  } catch (e) {
    const code = e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    console.error(`[${req.method} ${url.pathname}]`, e.message);
    if (code === 413) { res.on('finish', () => req.socket.destroySoon()); return send(res, code, { error: e.message }, { Connection: 'close' }); }
    return send(res, code, { error: e.message || 'server error' });
  }
});

// Only the entry point listens; tests import `server` and listen on port 0 themselves.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.on('unhandledRejection', (e) => console.error('unhandled', e?.message || e));
  process.on('uncaughtException', (e) => console.error('uncaught', e?.message || e));
  const n = loadKB();
  server.listen(PORT, () => {
    console.log(`Fraud Saathi on http://localhost:${PORT}`);
    console.log(`  speech (STT/TTS): ${hasSpeech() ? 'Gnani' : 'key not set -> browser fallback'} | LLM: ${hasLLM() ? 'on' : 'key not set -> rules engine'} | knowledge chunks: ${n}`);
  });
}
