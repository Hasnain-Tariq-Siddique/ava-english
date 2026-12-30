// Groq API client (OpenAI-compatible). Called straight from the app; the key stays on this phone.
// Self-healing: it discovers which models the user's key can use, picks the best one, and switches
// automatically if a model is removed or not allowed ("model not available" can't block the app any more).
import { encodeWav } from './wav.js';
import { encodeOpus } from './opus.js';
import { cleanData } from './store.js';

const BASE = 'https://api.groq.com/openai/v1';

export class ApiError extends Error {
  constructor(message, status, retryAfter, raw = '') { super(message); this.status = status; this.retryAfter = retryAfter; this.raw = raw; }
}

function friendly(status, body) {
  if (status === 401) return 'Your API key was not accepted. Open Settings and paste the key again.';
  if (status === 429) return 'Free limit reached for now. Wait a minute, or switch to the other free AI service in Me.';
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
// Best first. Every model has its own free daily limit, so when one is used up the next one takes over:
// in practice the learner never hits a wall.
const CHAT_PREF = ['llama-3.3-70b-versatile', 'moonshotai/kimi-k2-instruct-0905', 'moonshotai/kimi-k2-instruct', 'openai/gpt-oss-120b',
  'meta-llama/llama-4-maverick-17b-128e-instruct', 'qwen/qwen3-32b', 'openai/gpt-oss-20b', 'meta-llama/llama-4-scout-17b-16e-instruct',
  'llama-3.1-8b-instant', 'gemma2-9b-it'];
const CHECK_PREF = ['openai/gpt-oss-120b', 'llama-3.3-70b-versatile', 'moonshotai/kimi-k2-instruct-0905', 'moonshotai/kimi-k2-instruct',
  'openai/gpt-oss-20b', 'meta-llama/llama-4-maverick-17b-128e-instruct', 'qwen/qwen3-32b', 'llama-3.1-8b-instant', 'gemma2-9b-it'];
const STT_PREF = ['whisper-large-v3', 'whisper-large-v3-turbo', 'distil-whisper-large-v3-en'];
const NOT_CHAT = /whisper|tts|playai|orpheus|guard|prompt-guard|embed|compound|vision-only|safeguard/i;

export function pickModels(ids, avoid = []) {
  const ok = id => ids.includes(id) && !avoid.includes(id);
  const chatty = ids.filter(id => !NOT_CHAT.test(id) && !avoid.includes(id));
  const pick = pref => pref.find(ok) || chatty[0] || null;
  return { chat: pick(CHAT_PREF), check: pick(CHECK_PREF), stt: STT_PREF.find(ok) || ids.find(i => /whisper/i.test(i)) || null };
}

// hidden reasoning some models print first (<think> … </think>) is never shown or spoken
export function stripThink(t) {
  const s = String(t);
  const open = s.indexOf('<think>');
  if (open < 0) return s.trimStart();
  const close = s.indexOf('</think>', open);
  return close < 0 ? s.slice(0, open).trimStart() : (s.slice(0, open) + s.slice(close + 8)).trimStart();
}

// Whisper sometimes "hears" these on silence or noise; never treat them as the learner's words
// Only these exact short lines can be phantoms; anything else the learner says is always kept.
const PHANTOM = /^(thank you( (so much|very much|for watching|for listening))?|thanks for watching|you|bye|okay|so)[.!]?$/i;
const ALWAYS_PHANTOM = /^(thanks for watching|thank you for watching|subtitles by.*|please subscribe.*)[.!]?$/i;
export function isPhantom(text, segments = []) {
  const t = String(text || '').trim();
  if (!t) return true;
  if (ALWAYS_PHANTOM.test(t)) return true;
  const segs = Array.isArray(segments) ? segments : [];
  if (!segs.length) return false;                 // no confidence data: trust what was heard
  if (segs.every(s => (s.no_speech_prob ?? 0) > 0.75)) return true;   // Whisper itself says it was silence
  return PHANTOM.test(t) && segs.every(s => (s.no_speech_prob ?? 0) > 0.3 || (s.avg_logprob ?? 0) < -0.7);
}

export function extractJson(text) {
  const s = String(text || '').replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('The AI did not return valid data.');
  try { return cleanData(JSON.parse(s.slice(a, b + 1))); } catch { throw new Error('The AI answer was cut short. Please try again.'); }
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

// a request on a weak mobile line can hang for minutes: give up after a while so the app never stays on "Thinking"
export const TIMEOUT_MS = 60000;
export function withTimeout(fetchImpl, ms = TIMEOUT_MS) {
  return async (url, opts = {}) => {
    const ctl = new AbortController(), outer = opts.signal;
    let timedOut = false;
    const t = setTimeout(() => { timedOut = true; ctl.abort(); }, ms);
    const pass = () => ctl.abort();
    if (outer) { if (outer.aborted) ctl.abort(); else outer.addEventListener('abort', pass, { once: true }); }
    try { return await fetchImpl(url, { ...opts, signal: ctl.signal }); }
    catch (e) { if (timedOut) throw new TypeError('No answer from the network. Check your internet and try again.'); throw e; }
    finally { clearTimeout(t); }   // the outer signal stays linked: a streamed answer can still be stopped while it is read
  };
}

export class Groq {
  // models: { chat, check, stt } chosen for this key; onModels(models) persists a change.
  constructor(key, { fetchImpl = globalThis.fetch.bind(globalThis), models = {}, onModels = null } = {}) {
    this.key = key; this.base = BASE; this.provider = 'groq'; this.fetch = withTimeout(fetchImpl); this.models = { ...models }; this.onModels = onModels;
    this.bad = new Set();
    this.ids = null;              // models this key can use
    this.limited = new Map();     // model → time its free limit resets
    this.noExtras = new Set();   // models that rejected reasoning/json params
  }

  pick(ids, avoid) { return pickModels(ids, avoid); }

  headers(json = true) {
    const h = { Authorization: `Bearer ${this.key}` };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  }

  async listModels() {
    const r = await check(await this.fetch(`${this.base}/models`, { headers: this.headers(false) }));
    const j = await r.json();
    this.ids = (j.data || []).filter(m => m.active !== false).map(m => m.id);
    return this.ids;
  }

  avoid() {
    const now = Date.now();
    for (const [m, t] of this.limited) if (t <= now) this.limited.delete(m);
    return [...this.bad, ...this.limited.keys()];
  }

  // the best model for this job that is not used up right now
  best(kind) {
    if (!this.ids) return this.models[kind];
    return this.pick(this.ids, this.avoid())[kind] || this.models[kind];
  }

  // Called when the key is entered and whenever a model fails: choose the best models this key can use.
  async discover() {
    const ids = await this.listModels();
    const m = this.pick(ids, [...this.bad]);
    if (!m.chat) throw new ApiError(this.provider === 'gemini' ? 'Your Google key has no chat models available. Check aistudio.google.com.' : 'Your Groq account has no chat models available. Check console.groq.com.', 404);
    this.models = { ...this.models, ...m };
    this.onModels?.(this.models);
    return this.models;
  }

  async testKey() { return this.discover(); }

  async withModel(kind, fn, tries = 4) {
    if (!this.models[kind] || !this.ids) { try { await this.discover(); } catch (e) { if (!this.models[kind]) throw e; } }
    const model = this.best(kind);
    try { return await fn(model); }
    catch (e) {
      if (e?.name === 'AbortError' || tries <= 1) throw e;
      if (e instanceof ApiError && e.status === 429) {
        // this model's free limit is used up: rest it and move on to the next best model at once
        this.limited.set(model, Date.now() + Math.max(60, Math.min(e.retryAfter || 0, 24 * 3600)) * 1000);
        if (this.best(kind) === model) throw e;
        return this.withModel(kind, fn, tries - 1);
      }
      if (isModelProblem(e)) { this.bad.add(model); await this.discover(); return this.withModel(kind, fn, tries - 1); }
      if (e instanceof ApiError && e.status >= 500) { await new Promise(r => setTimeout(r, 400)); return fn(model); }
      throw e;
    }
  }

  extras(model) {
    if (this.noExtras.has(model)) return {};
    return /gpt-oss/.test(model) ? { reasoning_effort: 'low', include_reasoning: false } : {};
  }

  async post(path, model, body, signal) {
    try {
      return await check(await this.fetch(`${this.base}${path}`, { method: 'POST', headers: this.headers(), signal,
        body: JSON.stringify({ ...body, model, ...this.extras(model) }) }));
    } catch (e) {
      if (!isParamProblem(e) || this.noExtras.has(model)) throw e;
      this.noExtras.add(model);                 // this model doesn't take the extra settings: send plainly
      const { response_format, ...plain } = body;
      return check(await this.fetch(`${this.base}${path}`, { method: 'POST', headers: this.headers(), signal,
        body: JSON.stringify({ ...plain, model }) }));
    }
  }

  // opens the connection (and learns the models) before it is needed: called when a talk opens and when the learner starts to speak
  warm() {
    const now = Date.now();
    if (now - (this.warmAt || 0) < 45000) return;
    this.warmAt = now;
    (this.ids ? this.fetch(`${this.base}/models`, { headers: this.headers(false) }).then(r => r.text()) : this.discover()).catch(() => {});
  }

  async transcribe(samples16k, { prompt, language } = {}) {
    const small = this.noOpus ? null : await encodeOpus(samples16k);
    try { return await this.hear(samples16k, small, { prompt, language }); }
    catch (e) {
      if (!small || !(e instanceof ApiError) || ![400, 415, 422].includes(e.status)) throw e;
      this.noOpus = true;   // the service did not take the small file: send the plain one from now on
      return this.hear(samples16k, null, { prompt, language });
    }
  }
  hear(samples16k, small, { prompt, language }) {
    return this.withModel('stt', async model => {
      const fd = new FormData();
      if (small) fd.append('file', new Blob([small], { type: 'audio/ogg' }), 'speech.ogg');
      else fd.append('file', new Blob([encodeWav(samples16k)], { type: 'audio/wav' }), 'speech.wav');
      fd.append('model', model);
      fd.append('response_format', 'verbose_json');
      fd.append('timestamp_granularities[]', 'word');
      fd.append('timestamp_granularities[]', 'segment');   // segments carry the confidence used to skip silence
      fd.append('temperature', '0');
      if (prompt) fd.append('prompt', prompt);
      if (language) fd.append('language', language);
      const t0 = performance.now();
      const r = await check(await this.fetch(`${this.base}/audio/transcriptions`, { method: 'POST', headers: this.headers(false), body: fd }));
      const j = await r.json();
      return { text: (j.text || '').trim(), words: j.words || [], language: j.language, ms: performance.now() - t0,
        noSpeech: isPhantom(j.text, j.segments) };
    });
  }

  // Streams the reply; onDelta(text) per piece. Returns the full text. signal aborts.
  async chatStream(messages, { temperature = 0.7, maxTokens = 220, onDelta, signal, kind = 'chat' } = {}) {
    return this.withModel(kind, async model => {
      const r = await this.post('/chat/completions', model, { messages, temperature, max_completion_tokens: maxTokens, stream: true }, signal);
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      const st = {};
      let full = '', raw = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const d of parseSse(dec.decode(value, { stream: true }), st)) {
          raw += d;
          const clean = stripThink(raw);
          if (clean.length > full.length) { const piece = clean.slice(full.length); full = clean; onDelta?.(piece, full); }
        }
        if (st.done) break;
      }
      return full;
    });
  }

  // a JSON answer from a model that searches the web first (Groq's built-in browser search on the
  // gpt-oss models). Throws when no searching model works for this key, so callers can fall back.
  async searchJson(messages, { maxTokens = 3000, signal } = {}) {
    const ids = this.ids || [];
    const cands = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'].filter(m => !ids.length || ids.includes(m)).filter(m => !this.avoid().includes(m));
    let last = new Error('Web search is not available for this key right now.');
    for (const model of cands) {
      try {
        const r = await check(await this.fetch(`${this.base}/chat/completions`, { method: 'POST', headers: this.headers(), signal,
          body: JSON.stringify({ model, messages, temperature: 0.2, max_completion_tokens: maxTokens, tools: [{ type: 'browser_search' }], tool_choice: 'required', reasoning_effort: 'low' }) }));
        const j = await r.json(), msg = j.choices?.[0]?.message || {};
        const out = extractJson(stripThink(msg.content || '{}'));
        // the pages the search really opened, when the service lists them
        const found = (msg.executed_tools || []).flatMap(t => t?.search_results?.results || []).map(x => ({ title: x.title, url: x.url }));
        return { ...out, searched: true, found };
      } catch (e) { if (e?.name === 'AbortError') throw e; last = e; }
    }
    throw last;
  }

  async chatJson(messages, { temperature = 0.1, maxTokens = 700, signal, kind = 'check' } = {}) {
    return this.withModel(kind, async model => {
      const r = await this.post('/chat/completions', model, { messages, temperature, max_completion_tokens: Math.max(maxTokens, 900),   // a short limit cut answers in Urdu or Arabic in half
        response_format: { type: 'json_object' } }, signal);
      const j = await r.json();
      return extractJson(stripThink(j.choices?.[0]?.message?.content || '{}'));
    });
  }
}

// ---------------------------------------------------------------- Google Gemini (second free option)
// Same OpenAI-style API at Google. Free key from aistudio.google.com, no card. Used when the key starts with AIza.
export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
const NOT_GEMINI_CHAT = /image|embed|tts|audio|live|veo|imagen|aqa|vision|learnlm|robotics|computer-use|native/i;
const ver = id => { const m = String(id).match(/(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
// fast free models first (flash), newest first; lite models after; pro last (small free limit)
export function pickGemini(ids, avoid = []) {
  const ok = ids.filter(id => /^gemini/i.test(id) && !NOT_GEMINI_CHAT.test(id) && !avoid.includes(id));
  const rank = id => (/flash/i.test(id) ? (/lite/i.test(id) ? 1 : 0) : /pro/i.test(id) ? 3 : 2) * 100 - ver(id) + (/latest/i.test(id) ? -0.5 : 0) + (/preview|exp/i.test(id) ? 0.3 : 0);
  const sorted = [...ok].sort((a, b) => rank(a) - rank(b));
  const chat = sorted[0] || null;
  return { chat, check: chat, stt: chat };
}
export const isGeminiKey = k => /^AIza/.test(String(k || ''));

export class Gemini extends Groq {
  constructor(key, opts = {}) { super(key, opts); this.mustThink = new Set(); this.base = GEMINI_BASE; this.provider = 'gemini'; }
  pick(ids, avoid) { return pickGemini(ids, avoid); }
  async listModels() {
    const r = await check(await this.fetch(`${this.base}/models`, { headers: this.headers(false) }));
    const j = await r.json();
    this.ids = (j.data || []).map(m => String(m.id || '').replace(/^models\//, '')).filter(Boolean);
    return this.ids;
  }
  // thinking is kept low so replies stay quick; thinking tokens count, so leave room for them.
  // Talking and listening need no thinking at all (fast): models that insist on it get 'low' again.
  extras(model) { return this.noExtras.has(model) ? {} : { reasoning_effort: 'low' }; }
  async post(path, model, body, signal) {
    const b = { ...body };
    if (b.max_completion_tokens) b.max_completion_tokens = Math.max(1024, b.max_completion_tokens * 4);
    const quick = (body.stream || body.fast) && !this.mustThink.has(model); delete b.fast;
    if (!quick) return super.post(path, model, b, signal);
    try {
      return await check(await this.fetch(`${this.base}${path}`, { method: 'POST', headers: this.headers(), signal, body: JSON.stringify({ ...b, model, reasoning_effort: 'none' }) }));
    }
    catch (e) {
      if (!(e instanceof ApiError) || e.status !== 400) throw e;
      this.mustThink.add(model);
      return super.post(path, model, b, signal);
    }
  }
  async transcribe(samples16k, { prompt, language } = {}) {
    return this.withModel('stt', async model => {
      const wav = new Uint8Array(await new Blob([encodeWav(samples16k)]).arrayBuffer());
      let bin = ''; for (let i = 0; i < wav.length; i += 0x8000) bin += String.fromCharCode.apply(null, wav.subarray(i, i + 0x8000));
      const t0 = performance.now();
      const ask = `Write down exactly what the speaker says${language ? ` (language code ${language})` : ''}. Keep their grammar mistakes, do not correct anything. If there is no speech, answer with nothing. Answer with the words only.${prompt ? ` Words that may appear: ${prompt}` : ''}`;
      const r = await this.post('/chat/completions', model, { temperature: 0, max_completion_tokens: 400, fast: true,
        messages: [{ role: 'user', content: [{ type: 'text', text: ask }, { type: 'input_audio', input_audio: { data: btoa(bin), format: 'wav' } }] }] });
      const j = await r.json();
      const text = stripThink(j.choices?.[0]?.message?.content || '').trim().replace(/^["“]|["”]$/g, '');
      return { text, words: [], language, ms: performance.now() - t0, noSpeech: isPhantom(text) };
    });
  }
  async searchJson() { throw new Error('Web search is not available with a Google key.'); }
}

// one client for any key: Groq keys start with gsk_, Google keys with AIza
export function makeClient(key, opts) { return isGeminiKey(key) ? new Gemini(key, opts) : new Groq(key, opts); }
