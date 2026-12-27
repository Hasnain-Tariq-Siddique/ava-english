// Voice activity detection for hands-free turns. Pure logic (no browser APIs) so it can be unit-tested.
// Works on 30 ms frames of Float32 audio at 16 kHz. Energy + adaptive noise floor + zero-crossing check.

export const SR = 16000;
export const FRAME = 480; // 30 ms

export const DEFAULTS = {
  startMs: 180,        // voiced time inside the window needed to start a turn
  endSilenceMs: 1500,  // pause that ends the learner's turn
  shortExtraMs: 500,   // after only a few words people stop to think: wait a little longer
  prerollMs: 300,
  minSpeechMs: 350,
  maxUtteranceS: 90,
  maybeMs: 0,          // 450 in a talk. A short pause: the words so far can already be written down while we wait
  maxMaybes: 3,        // per answer, to save the free limit
  cutMs: 240,          // voiced time needed to interrupt Ava
  echoRatio: 1.8,      // while Ava speaks, the learner must be this much louder than her own echo in the microphone
  energyRatio: 3.0,
  minEnergy: 0.006,
};

export function rms(frame) {
  let s = 0;
  for (let i = 0; i < frame.length; i++) s += frame[i] * frame[i];
  return Math.sqrt(s / frame.length);
}

function zcr(frame) {
  let z = 0;
  for (let i = 1; i < frame.length; i++) if ((frame[i] >= 0) !== (frame[i - 1] >= 0)) z++;
  return z / frame.length;
}

export class Segmenter {
  constructor(cfg = {}) {
    this.cfg = { ...DEFAULTS, ...cfg };
    this.noiseFloor = 0.004;
    this.level = 0;
    this.mode = 'talk';   // talk: the learner's turn; think: Ava is thinking; ava: Ava is speaking
    this.echo = 0;        // how loud Ava's own voice comes back into the microphone
    this.calib = { heard: 600, total: 1200 };   // the first moment of her voice is used to measure it
    this.ids = 0;
    this.reset();
  }

  reset() {
    const c = this.cfg;
    this.pre = [];
    this.preMax = Math.max(1, Math.round(c.prerollMs / 30));
    this.win = [];
    this.winMax = Math.max(1, Math.round((c.startMs * 2) / 30));
    this.buf = [];
    this.inSpeech = false;
    this.silenceMs = 0;
    this.speechMs = 0;
    this.spec = null; this.early = 0; this.maybes = 0; this.peak = 0;
  }

  // the interruption was only Ava's echo: be less sensitive from now on
  falseCut() { this.echo = Math.max(this.echo * 1.5, this.peakCut * 0.8 || 0); }

  // the words so far already make a finished sentence: a shorter pause is enough
  endSoon(id, ms) { if (this.inSpeech && this.spec?.id === id) this.early = ms; }

  voiced(frame) {
    const e = rms(frame);
    this.level = e;
    const z = zcr(frame);
    // speech: louder than the room AND not pure hiss (very high zero-crossing) or hum (almost none)
    const base = Math.max(this.cfg.minEnergy, this.noiseFloor * this.cfg.energyRatio);
    if (this.mode === 'ava' && !this.inSpeech) {
      if (this.calib.total > 0 && this.calib.heard > 0) {
        this.calib.total -= 30; if (e > 0.004) this.calib.heard -= 30;
        this.echo = Math.max(this.echo, e);
        return false;
      }
      const over = e > Math.max(base, this.echo * this.cfg.echoRatio) && z > 0.01 && z < 0.45;
      if (over) this.peak = Math.max(this.peak, e); else this.echo = Math.max(e, this.echo * 0.995);
      return over;   // the room noise is not learned from Ava's voice
    }
    const loud = e > base;
    const v = loud && z > 0.01 && z < 0.45;
    if (!v) this.noiseFloor = 0.95 * this.noiseFloor + 0.05 * Math.min(e, 0.05);
    return v;
  }

  // returns null | {type:'start'} | {type:'end', audio:Float32Array, speechMs, endedBy, trailingMs} | {type:'discard'}
  process(frame) {
    const c = this.cfg;
    const v = this.voiced(frame);
    if (!this.inSpeech) {
      this.pre.push(frame);
      if (this.pre.length > this.preMax) this.pre.shift();
      this.win.push(v);
      if (this.win.length > this.winMax) this.win.shift();
      const voicedMs = this.win.filter(Boolean).length * 30;
      if (voicedMs >= (this.mode === 'talk' ? c.startMs : c.cutMs)) {
        this.peakCut = this.peak;
        this.inSpeech = true;
        this.buf = this.pre.slice();
        this.speechMs = voicedMs;
        this.silenceMs = 0;
        this.win = [];
        return { type: 'start' };
      }
      return null;
    }
    this.buf.push(frame);
    if (v) {
      this.speechMs += 30; this.silenceMs = 0;
      if (this.spec && this.speechMs - this.spec.speechMs > 60) { this.spec = null; this.early = 0; }   // still talking: what was written down is too short
    } else { this.silenceMs += 30; }
    const totalS = (this.buf.length * 30) / 1000;
    let endedBy = null;
    const need = this.early || (this.mode === 'ava' && this.speechMs < 900 ? Math.min(900, c.endSilenceMs)   // a short word over Ava's voice: find out quickly what it was
      : c.endSilenceMs + (this.speechMs < 1500 ? c.shortExtraMs : 0));
    if (this.silenceMs >= need) endedBy = 'silence';
    else if (totalS >= c.maxUtteranceS) endedBy = 'max_length';
    if (!endedBy) {
      if (c.maybeMs && !this.spec && this.silenceMs >= c.maybeMs && this.speechMs >= 450 && this.maybes < c.maxMaybes) {
        this.maybes++; this.spec = { id: ++this.ids, speechMs: this.speechMs };
        return { type: 'maybe', id: this.spec.id, audio: this.clip() };
      }
      return null;
    }
    return this.finish(endedBy);
  }

  // the answer so far, without the long silence at its end
  clip() {
    const keep = this.buf.length - Math.max(0, Math.floor((this.silenceMs - 200) / 30));
    const frames = this.buf.slice(0, Math.max(1, keep));
    const audio = new Float32Array(frames.length * FRAME);
    frames.forEach((f, i) => audio.set(f, i * FRAME));
    return audio;
  }

  finish(endedBy = 'button') {
    if (!this.inSpeech || !this.buf.length) { this.reset(); return null; }
    const out = { type: 'end', audio: this.clip(), spec: this.spec?.id || 0, speechMs: this.speechMs, endedBy, trailingMs: this.silenceMs };
    const tooShort = this.speechMs < this.cfg.minSpeechMs;
    this.reset();
    return tooShort ? { type: 'discard' } : out;
  }
}

// Does this sound like a finished answer? Then Ava can answer sooner. "I went there because" is not finished: she waits.
const HANGING = new Set(('and but because so or if when while that which who to the a an my your his her our their this of in on at with for from about by as is are was were am be been has have had do does did will would can could should ' +
  'i he she we they it um umm uh er like then than very really not just also maybe well').split(' '));
export function looksDone(text) {
  const t = String(text || '').trim();
  if (!/[.!?。！？؟۔।]["'”’)]*$/.test(t) || /(\.\.\.|…)["'”’)]*$/.test(t)) return false;
  const w = t.toLowerCase().replace(/[^\p{L}\p{N}\p{M}' ]/gu, ' ').split(/\s+/).filter(Boolean);
  if (w.length < 3) return /[\u3040-\u30ff\u4e00-\u9fff]{5,}/.test(t);   // one or two words: people often go on
  return !HANGING.has(w[w.length - 1]);
}

// The microphone may catch Ava's own voice when the learner interrupts her. Returns only the learner's words ('' = it was only Ava).
export function stripEcho(text, ava) {
  const words = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\p{M}' ]/gu, ' ').split(/\s+/).filter(Boolean);
  const raw = String(text || '').trim().split(/\s+/).filter(Boolean), said = ` ${words(ava).join(' ')} `;
  let n = 0;
  for (let i = 1; i <= raw.length; i++) { const w = words(raw.slice(0, i).join(' ')); if (w.length && said.includes(` ${w.join(' ')} `)) n = i; else if (w.length) break; }
  const cnt = words(raw.slice(0, n).join(' ')).length;
  return cnt >= 3 ? raw.slice(n).join(' ') : raw.join(' ');   // one or two shared words are normal ("yes", "I think")
}
