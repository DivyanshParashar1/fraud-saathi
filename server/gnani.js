// Client for Gnani speech (https://docs.gnani.ai: Prisma v3.0 STT with auto language detection, Timbre TTS).
// The decider LLM client lives in llm.js. Uses only Node's built-in fetch.

const BASE = process.env.GNANI_BASE_URL || 'https://api.vachana.ai';
const real = (v) => (v && !/^(your[-_]|changeme|xxx|<)/i.test(v.trim()) ? v.trim() : '');
const KEY = () => real(process.env.GNANI_API_KEY);

export const hasSpeech = () => Boolean(KEY());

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
