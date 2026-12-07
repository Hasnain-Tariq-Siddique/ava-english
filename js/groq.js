// Groq API client (OpenAI-compatible). Called straight from the browser; the key stays on this phone.
import { encodeWav } from './wav.js';

const BASE = 'https://api.groq.com/openai/v1';

export class ApiError extends Error {
  constructor(message, status, retryAfter) { super(message); this.status = status; this.retryAfter = retryAfter; }
}

function friendly(status, body) {
  if (status === 401) return 'Your API key was not accepted. Check it in Settings.';
  if (status === 429) return 'Free limit reached for now. Wait a minute and try again.';
  if (status === 404) return 'This AI model is not available. Pick another model in Settings.';
  if (status >= 500) return 'The AI service is having problems. Try again in a moment.';
  try { return JSON.parse(body).error.message; } catch { return `Request failed (${status}).`; }
}

async function check(r) {
  if (r.ok) return r;
  const body = await r.text();
  throw new ApiError(friendly(r.status, body), r.status, Number(r.headers.get('retry-after')) || null);
}

// Parse an OpenAI-style SSE stream into content deltas. Exported for tests.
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
  constructor(key, fetchImpl = globalThis.fetch.bind(globalThis)) { this.key = key; this.fetch = fetchImpl; }

  headers(json = true) {
    const h = { Authorization: `Bearer ${this.key}` };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  }

  async testKey() {
    const r = await check(await this.fetch(`${BASE}/models`, { headers: this.headers(false) }));
    const j = await r.json();
    return (j.data || []).map(m => m.id);
  }

  async transcribe(samples16k, { model, prompt, language } = {}) {
    const fd = new FormData();
    fd.append('file', new Blob([encodeWav(samples16k)], { type: 'audio/wav' }), 'speech.wav');
    fd.append('model', model || 'whisper-large-v3-turbo');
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
  }

  // Streams the reply; onDelta(text) per piece. Returns the full text. signal aborts.
  async chatStream(messages, { model, temperature = 0.7, maxTokens = 220, onDelta, signal } = {}) {
    const r = await check(await this.fetch(`${BASE}/chat/completions`, {
      method: 'POST', headers: this.headers(), signal,
      body: JSON.stringify({ model, messages, temperature, max_completion_tokens: maxTokens, stream: true }),
    }));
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
  }

  async chatJson(messages, { model, temperature = 0.1, maxTokens = 600, signal } = {}) {
    const r = await check(await this.fetch(`${BASE}/chat/completions`, {
      method: 'POST', headers: this.headers(), signal,
      body: JSON.stringify({ model, messages, temperature, max_completion_tokens: maxTokens,
        response_format: { type: 'json_object' } }),
    }));
    const j = await r.json();
    return JSON.parse(j.choices?.[0]?.message?.content || '{}');
  }
}
