// Clients for Gnani speech (https://docs.gnani.ai: Prisma v3.0 STT with auto language detection, Timbre TTS)
// and for the decider LLM on OpenRouter (OpenAI-compatible). Uses only Node's built-in fetch.

const BASE = process.env.GNANI_BASE_URL || 'https://api.vachana.ai';
const real = (v) => (v && !/^(your[-_]|changeme|xxx|<)/i.test(v.trim()) ? v.trim() : '');
const KEY = () => real(process.env.GNANI_API_KEY);

// The decider LLM runs on OpenRouter (OpenAI-compatible). LLM_BASE_URL / LLM_API_KEY / LLM_MODEL override it
// with any other OpenAI-compatible endpoint.
const OPENROUTER = 'https://openrouter.ai/api';
const LLM_BASE = () => process.env.LLM_BASE_URL || OPENROUTER;
const LLM_KEY = () => real(process.env.LLM_API_KEY) || real(process.env.OPENROUTER_API_KEY);
const LLM_MODEL = () => process.env.LLM_MODEL || 'google/gemini-3.7-flash';
const LLM_FALLBACK = () => process.env.LLM_FALLBACK_MODEL ?? 'google/gemini-3.1-flash-lite';
export const llmModel = () => LLM_MODEL();

export const hasSpeech = () => Boolean(KEY());
export const hasLLM = () => Boolean(LLM_KEY());

class GnaniError extends Error {
  constructor(msg, status, body) { super(msg); this.status = status; this.body = body; }
}

async function withTimeout(promise, ms, label) {
  let t;
  const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new GnaniError(`${label} timed out after ${ms}ms`, 504)), ms); });
  try { return await Promise.race([promise, timeout]); } finally { clearTimeout(t); }
}

// audio: Buffer, mime: e.g. audio/wav. Returns { transcript, detected_language_code, latency }.
export async function stt(audio, mime = 'audio/wav') {
  if (!KEY()) throw new GnaniError('GNANI_API_KEY not set', 401);
  const ext = mime.includes('mpeg') ? 'mp3' : mime.includes('ogg') ? 'ogg' : mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac') ? 'm4a' : 'wav';
  const form = new FormData();
  form.append('audio_file', new Blob([audio], { type: mime }), `speech.${ext}`);
  form.append('model', 'prisma-v3.0');
  form.append('language_code', process.env.STT_LANGUAGE || 'indic-auto');
  // "transcribe" keeps English words in Latin and digits as digits (good for amounts, UTRs, phone numbers).
  form.append('format', process.env.STT_FORMAT || 'transcribe');
  const res = await withTimeout(fetch(`${BASE}/stt/v3`, { method: 'POST', headers: { 'X-API-Key-ID': KEY() }, body: form }), 25000, 'STT');
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) throw new GnaniError(body?.error?.message || body?.detail || `STT HTTP ${res.status}`, res.status, body);
  return { transcript: body.transcript || '', detected_language_code: body.detected_language_code || null, latency: body.end_to_end_latency };
}

async function callModel(model, messages, { schema, temperature, maxTokens }) {
  const isOR = LLM_BASE() === OPENROUTER;
  const base = { model, messages, temperature, max_tokens: maxTokens };
  // Voice needs speed: keep thinking short. OpenRouter's unified `reasoning` field; dropped automatically if rejected.
  const effort = process.env.LLM_REASONING ?? 'low';
  const extras = isOR ? { ...(effort && effort !== 'off' ? { reasoning: { effort } } : {}), provider: { require_parameters: true, sort: 'latency' } } : {};
  const attempts = [];
  if (schema) attempts.push({ ...base, ...extras, response_format: { type: 'json_schema', json_schema: { name: 'fraud_saathi_turn', strict: true, schema } } });
  attempts.push({ ...base, response_format: { type: 'json_object' } });
  attempts.push(base);
  let lastErr;
  for (const body of attempts) {
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${LLM_KEY()}` };
    if (isOR) { headers['HTTP-Referer'] = process.env.APP_URL || 'https://github.com/fraud-saathi'; headers['X-Title'] = 'Fraud Saathi'; }
    const res = await withTimeout(fetch(`${LLM_BASE()}/v1/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body) }), Number(process.env.LLM_TIMEOUT_MS || 20000), 'LLM');
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.choices?.[0]) {
      const msg = json.choices[0].message || {};
      return { content: msg.content || '', finish: json.choices[0].finish_reason, usage: json.usage, model: json.model || model };
    }
    lastErr = new GnaniError(json?.error?.message || json?.message || `LLM HTTP ${res.status}`, res.status, json);
    if (res.status !== 400 && res.status !== 422 && res.status !== 404) break; // only retry other shapes on request-shape errors
  }
  throw lastErr;
}

// Primary model first; on timeout, outage or rate limit, one retry on the faster fallback model.
export async function chat(messages, { schema, temperature = 0.2, maxTokens = 1400 } = {}) {
  if (!LLM_KEY()) throw new GnaniError('LLM key not set', 401);
  const opts = { schema, temperature, maxTokens };
  try {
    return await callModel(LLM_MODEL(), messages, opts);
  } catch (e) {
    const fb = LLM_FALLBACK();
    if (!fb || fb === LLM_MODEL() || e.status === 401 || e.status === 402) throw e;
    return callModel(fb, messages, opts);
  }
}

// Returns { audio: Buffer, mime }.
export async function tts(text, language = 'hi-IN', voiceOverride) {
  if (!KEY()) throw new GnaniError('GNANI_API_KEY not set', 401);
  const model = process.env.TTS_MODEL || 'timbre-v3.0';
  const voice = voiceOverride || process.env.TTS_VOICE || (model === 'timbre-v3.0' ? 'Shivani' : 'Nalini');
  const make = (lang) => ({
    text: String(text).slice(0, 1500), model, voice, language: lang, speed: 1.0,
    audio_config: { sample_rate: 24000, num_channels: 1, container: 'mp3', bitrate: '64k' },
  });
  let lastErr;
  for (const lang of [language, 'auto']) {
    const res = await withTimeout(fetch(`${BASE}/api/v1/tts/inference`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-API-Key-ID': KEY() }, body: JSON.stringify(make(lang)),
    }), 30000, 'TTS');
    if (res.ok) return { audio: Buffer.from(await res.arrayBuffer()), mime: res.headers.get('content-type') || 'audio/mpeg' };
    const body = await res.json().catch(() => ({}));
    lastErr = new GnaniError(body?.message || body?.detail?.message || `TTS HTTP ${res.status}`, res.status, body);
    if (res.status === 401 || res.status === 429) break;
  }
  throw lastErr;
}
