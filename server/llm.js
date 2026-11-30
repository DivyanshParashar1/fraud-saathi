// Decider LLM client on OpenRouter (OpenAI-compatible). Uses only Node's built-in fetch.
const real = (v) => (v && !/^(your[-_]|changeme|xxx|<)/i.test(v.trim()) ? v.trim() : '');

// The decider LLM runs on OpenRouter (OpenAI-compatible). LLM_BASE_URL / LLM_API_KEY / LLM_MODEL override it
// with any other OpenAI-compatible endpoint.
const OPENROUTER = 'https://openrouter.ai/api';
const LLM_BASE = () => process.env.LLM_BASE_URL || OPENROUTER;
const LLM_KEY = () => real(process.env.LLM_API_KEY) || real(process.env.OPENROUTER_API_KEY);
const LLM_MODEL = () => process.env.LLM_MODEL || 'google/gemini-3.7-flash';
const LLM_FALLBACK = () => process.env.LLM_FALLBACK_MODEL ?? 'google/gemini-3.1-flash-lite';
export const llmModel = () => LLM_MODEL();
export const hasLLM = () => Boolean(LLM_KEY());

class LLMError extends Error {
  constructor(msg, status, body) { super(msg); this.status = status; this.body = body; }
}

async function withTimeout(promise, ms, label) {
  let t;
  const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new LLMError(`${label} timed out after ${ms}ms`, 504)), ms); });
  try { return await Promise.race([promise, timeout]); } finally { clearTimeout(t); }
}

async function callModel(model, messages, { schema, temperature, maxTokens }) {
  const isOR = LLM_BASE() === OPENROUTER;
  const base = { model, messages, temperature, max_tokens: maxTokens };
  // Voice needs speed: keep thinking short. OpenRouter's unified `reasoning` field; dropped automatically if rejected.
  // Probed on gemini-3.7-flash: 'off' sends no field, which leaves default thinking ON (~500 reasoning tokens, 13 s);
  // 'minimal' and 'low' both use 0 reasoning tokens (~8-9 s, dominated by ~650 output tokens).
  const effort = process.env.LLM_REASONING ?? 'minimal';
  const extras = isOR ? { ...(effort && effort !== 'off' ? { reasoning: { effort } } : {}), provider: { require_parameters: true, sort: 'latency' } } : {};
  const t0 = Date.now();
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
      const u = json.usage || {};
      // Cut off by the token limit => the JSON is truncated; treat as a failure so the caller falls back.
      if (json.choices[0].finish_reason === 'length') { lastErr = new LLMError('LLM output truncated (finish=length)', 502, json); break; }
      // meta is safe to expose (no secrets): lets eval/UI read model, latency and whether thinking ate the token budget.
      return { content: msg.content || '', finish: json.choices[0].finish_reason, usage: u, model: json.model || model,
        meta: { model: json.model || model, finish: json.choices[0].finish_reason, ms: Date.now() - t0, reasoning_tokens: u.completion_tokens_details?.reasoning_tokens ?? 0, completion_tokens: u.completion_tokens ?? null } };
    }
    lastErr = new LLMError(json?.error?.message || json?.message || `LLM HTTP ${res.status}`, res.status, json);
    if (res.status !== 400 && res.status !== 422 && res.status !== 404) break; // only retry other shapes on request-shape errors
  }
  throw lastErr;
}

// Primary model first; on timeout, outage or rate limit, one retry on the faster fallback model.
export async function chat(messages, { schema, temperature = 0.2, maxTokens = 2000 } = {}) {
  if (!LLM_KEY()) throw new LLMError('LLM key not set', 401);
  const opts = { schema, temperature, maxTokens };
  try {
    return await callModel(LLM_MODEL(), messages, opts);
  } catch (e) {
    const fb = LLM_FALLBACK();
    if (!fb || fb === LLM_MODEL() || e.status === 401 || e.status === 402) throw e;
    return callModel(fb, messages, opts);
  }
}
