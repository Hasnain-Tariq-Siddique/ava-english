// Groq API client (OpenAI-compatible). Called straight from the app; the key stays on this phone.
// Self-healing: it discovers which models the user's key can use, picks the best one, and switches
// automatically if a model is removed or not allowed ("model not available" can't block the app any more).
import { encodeWav } from './wav.js';

const BASE = 'https://api.groq.com/openai/v1';

export class ApiError extends Error {
  constructor(message, status, retryAfter, raw = '') { super(message); this.status = status; this.retryAfter = retryAfter; this.raw = raw; }
}

function friendly(status, body) {
  if (status === 401) return 'Your API key was not accepted. Open Settings and paste the key again.';
  if (status === 429) return 'Free limit reached for a moment. Wait a minute and try again.';
  if (status === 413) return 'That recording was too long. Try a shorter answer.';
  if (status >= 500) return 'The AI service is busy. Trying again usually works.';
  try { return JSON.parse(body).error.message; } catch { return `Request failed (${status}).`; }
}

export function isModelProblem(e) {
  if (!(e instanceof ApiError)) return false;
  const t = `${e.message} ${e.raw}`.toLowerCase();
  return e.status === 404 || /model.*(not found|does not exist|decommission|not available|no access|not have access|blocked|terms)/.test(t);
}

function isParamProblem(e) {
  return e instanceof ApiError && e.status === 400 && /(reasoning|include_reasoning|response_format|json_object|unsupported|property|parameter)/i.test(`${e.message} ${e.raw}`);
}

async function check(r) {
  if (r.ok) return r;
  const body = await r.text();
  throw new ApiError(friendly(r.status, body), r.status, Number(r.headers.get('retry-after')) || null, body);
}

// ---- model choice (pure, unit-tested) ----
const CHAT_PREF = ['openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'llama-3.1-8b-instant',
  'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct', 'qwen/qwen3-32b', 'gemma2-9b-it'];
const CHECK_PREF = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'qwen/qwen3-32b',
  'meta-llama/llama-4-maverick-17b-128e-instruct', 'llama-3.1-8b-instant', 'gemma2-9b-it'];
const STT_PREF = ['whisper-large-v3-turbo', 'whisper-large-v3', 'distil-whisper-large-v3-en'];
const NOT_CHAT = /whisper|tts|playai|orpheus|guard|prompt-guard|embed|compound|vision-only|safeguard/i;

export function pickModels(ids, avoid = []) {
  const ok = id => ids.includes(id) && !avoid.includes(id);
  const chatty = ids.filter(id => !NOT_CHAT.test(id) && !avoid.includes(id));
  const pick = pref => pref.find(ok) || chatty[0] || null;
  return { chat: pick(CHAT_PREF), check: pick(CHECK_PREF), stt: STT_PREF.find(ok) || ids.find(i => /whisper/i.test(i)) || null };
}

export function extractJson(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('The AI did not return valid data.');
  return JSON.parse(s.slice(a, b + 1));
}

// Parse an OpenAI-style SSE stream into content deltas (reasoning text is ignored). Exported for tests.
export function* parseSse(chunk, state) {
  state.buf = (state.buf || '') + chunk;
  let i;
  while ((i = state.buf.indexOf('\n')) >= 0) {
    const line = state.buf.slice(0, i).trim();
    state.buf = state.buf.slice(i + 1);
    if (!line.startsWith('data:')) continue;
    const data = line.slice(5).trim();
    if (data === '[DONE]') { state.done = true; return; }
    try {
      const j = JSON.parse(data);
      const d = j.choices?.[0]?.delta?.content;
      if (d) yield d;
    } catch { /* partial line — wait for more */ }
  }
}

export class Groq {
  // models: { chat, check, stt } chosen for this key; onModels(models) persists a change.
  constructor(key, { fetchImpl = globalThis.fetch.bind(globalThis), models = {}, onModels = null } = {}) {
    this.key = key; this.fetch = fetchImpl; this.models = { ...models }; this.onModels = onModels;
    this.bad = new Set();
    this.noExtras = new Set();   // models that rejected reasoning/json params
  }

  headers(json = true) {
    const h = { Authorization: `Bearer ${this.key}` };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  }

  async listModels() {
    const r = await check(await this.fetch(`${BASE}/models`, { headers: this.headers(false) }));
    const j = await r.json();
    return (j.data || []).filter(m => m.active !== false).map(m => m.id);
  }

  // Called when the key is entered and whenever a model fails: choose the best models this key can use.
  async discover() {
    const ids = await this.listModels();
    const m = pickModels(ids, [...this.bad]);
    if (!m.chat) throw new ApiError('Your Groq account has no chat models available. Check console.groq.com.', 404);
    this.models = { ...this.models, ...m };
    this.onModels?.(this.models);
    return this.models;
  }

  async testKey() { return this.discover(); }

  async withModel(kind, fn) {
    if (!this.models[kind]) await this.discover();
    try { return await fn(this.models[kind]); }
    catch (e) {
      if (!isModelProblem(e)) throw e;
      this.bad.add(this.models[kind]);          // switch to the next best model and retry once
      await this.discover();
      return fn(this.models[kind]);
    }
  }

  extras(model) {
    if (this.noExtras.has(model)) return {};
    return /gpt-oss/.test(model) ? { reasoning_effort: 'low', include_reasoning: false } : {};
  }

  async post(path, model, body, signal) {
    try {
      return await check(await this.fetch(`${BASE}${path}`, { method: 'POST', headers: this.headers(), signal,
        body: JSON.stringify({ ...body, model, ...this.extras(model) }) }));
    } catch (e) {
      if (!isParamProblem(e) || this.noExtras.has(model)) throw e;
      this.noExtras.add(model);                 // this model doesn't take the extra settings: send plainly
      const { response_format, ...plain } = body;
      return check(await this.fetch(`${BASE}${path}`, { method: 'POST', headers: this.headers(), signal,
        body: JSON.stringify({ ...plain, model }) }));
    }
  }

  async transcribe(samples16k, { prompt, language } = {}) {
    return this.withModel('stt', async model => {
      const fd = new FormData();
      fd.append('file', new Blob([encodeWav(samples16k)], { type: 'audio/wav' }), 'speech.wav');
      fd.append('model', model);
      fd.append('response_format', 'verbose_json');
      fd.append('timestamp_granularities[]', 'word');
      fd.append('temperature', '0');
      if (prompt) fd.append('prompt', prompt);
      if (language) fd.append('language', language);
      const t0 = performance.now();
      const r = await check(await this.fetch(`${BASE}/audio/transcriptions`, { method: 'POST', headers: this.headers(false), body: fd }));
      const j = await r.json();
      return { text: (j.text || '').trim(), words: j.words || [], language: j.language, ms: performance.now() - t0,
        noSpeech: (j.segments || []).length > 0 && (j.segments || []).every(s => (s.no_speech_prob ?? 0) > 0.6) };
    });
  }

  // Streams the reply; onDelta(text) per piece. Returns the full text. signal aborts.
  async chatStream(messages, { temperature = 0.7, maxTokens = 220, onDelta, signal, kind = 'chat' } = {}) {
    return this.withModel(kind, async model => {
      const r = await this.post('/chat/completions', model, { messages, temperature, max_completion_tokens: maxTokens, stream: true }, signal);
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      const st = {};
      let full = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const d of parseSse(dec.decode(value, { stream: true }), st)) { full += d; onDelta?.(d, full); }
        if (st.done) break;
      }
      return full;
    });
  }

  async chatJson(messages, { temperature = 0.1, maxTokens = 700, signal, kind = 'check' } = {}) {
    return this.withModel(kind, async model => {
      const r = await this.post('/chat/completions', model, { messages, temperature, max_completion_tokens: maxTokens,
        response_format: { type: 'json_object' } }, signal);
      const j = await r.json();
      return extractJson(j.choices?.[0]?.message?.content || '{}');
    });
  }
}
