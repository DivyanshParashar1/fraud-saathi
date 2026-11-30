// Decider LLM client on OpenRouter (OpenAI-compatible). Uses only Node's built-in fetch.
const real = (v) => (v && !/^(your[-_]|changeme|xxx|<)/i.test(v.trim()) ? v.trim() : '');

// The decider LLM runs on OpenRouter (OpenAI-compatible). LLM_BASE_URL / LLM_API_KEY / LLM_MODEL override it
// with any other OpenAI-compatible endpoint.
const OPENROUTER = 'https://openrouter.ai/api';
const LLM_BASE = () => process.env.LLM_BASE_URL || OPENROUTER;
const LLM_KEY = () => real(process.env.LLM_API_KEY) || real(process.env.OPENROUTER_API_KEY);
// Probed: 3.1-flash-lite answers in ~3 s and 3.7-flash in ~7-9 s, so lite is primary; 3.5-flash-lite is the fast fallback that fits the rest of the budget.
const LLM_MODEL = () => process.env.LLM_MODEL || 'google/gemini-3.1-flash-lite';
const LLM_FALLBACK = () => process.env.LLM_FALLBACK_MODEL ?? 'google/gemini-3.5-flash-lite';
// One latency budget for the whole turn (primary + fallback + request-shape retries). LLM_TIMEOUT_MS is a legacy alias.
const BUDGET_MS = () => Number(process.env.LLM_BUDGET_MS || process.env.LLM_TIMEOUT_MS) || 10000;
const MIN_FALLBACK_MS = 4000; // the primary is capped at budget minus this (6 s of 10 s), so the fallback gets >= 4 s
export const llmModel = () => LLM_MODEL();
export const hasLLM = () => Boolean(LLM_KEY());

class LLMError extends Error {
  constructor(msg, status, body) { super(msg); this.status = status; this.body = body; }
}


// deadline: absolute epoch ms; every attempt (including request-shape retries) gets only what is left.
async function callModel(model, messages, { schema, temperature, maxTokens }, deadline) {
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
    const left = deadline - Date.now();
    if (left <= 0) { lastErr = lastErr || new LLMError('LLM budget exhausted', 504); break; }
    let res, json;
    try {
      // The signal covers the body read too, so a stalled stream cannot outlive the deadline.
      const signal = AbortSignal.timeout(left);
      res = await fetch(`${LLM_BASE()}/v1/chat/completions`, { method: 'POST', headers, body: JSON.stringify(body), signal });
      json = await res.json().catch((e) => { if (signal.aborted) throw e; return {}; });
    } catch (e) { throw new LLMError(`LLM timed out (${left}ms left of budget)`, 504); }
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

// Primary model first; on timeout, outage or rate limit, one retry on the faster fallback model. The primary is
// capped so that MIN_FALLBACK_MS is left for the fallback; the fallback only gets what remains of the budget.
export async function chat(messages, { schema, temperature = 0.2, maxTokens = 2000 } = {}) {
  if (!LLM_KEY()) throw new LLMError('LLM key not set', 401);
  const opts = { schema, temperature, maxTokens };
  const start = Date.now(); const end = start + BUDGET_MS();
  const fb = LLM_FALLBACK();
  const hasFb = fb && fb !== LLM_MODEL();
  try {
    return await callModel(LLM_MODEL(), messages, opts, hasFb ? Math.max(start + MIN_FALLBACK_MS, end - MIN_FALLBACK_MS) : end);
  } catch (e) {
    if (!hasFb || e.status === 401 || e.status === 402 || end - Date.now() < MIN_FALLBACK_MS - 100) throw e; // 100 ms slack: the primary's own cap lands just under the minimum
    return callModel(fb, messages, opts, end);
  }
}
