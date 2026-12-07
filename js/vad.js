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
  }

  voiced(frame) {
    const e = rms(frame);
    this.level = e;
    const z = zcr(frame);
    // speech: louder than the room AND not pure hiss (very high zero-crossing) or hum (almost none)
    const loud = e > Math.max(this.cfg.minEnergy, this.noiseFloor * this.cfg.energyRatio);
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
      if (voicedMs >= c.startMs) {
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
    if (v) { this.speechMs += 30; this.silenceMs = 0; } else { this.silenceMs += 30; }
    const totalS = (this.buf.length * 30) / 1000;
    let endedBy = null;
    const need = c.endSilenceMs + (this.speechMs < 1500 ? c.shortExtraMs : 0);
    if (this.silenceMs >= need) endedBy = 'silence';
    else if (totalS >= c.maxUtteranceS) endedBy = 'max_length';
    if (!endedBy) return null;
    return this.finish(endedBy);
  }

  finish(endedBy = 'button') {
    if (!this.inSpeech || !this.buf.length) { this.reset(); return null; }
    const keep = this.buf.length - Math.max(0, Math.floor((this.silenceMs - 200) / 30));
    const frames = this.buf.slice(0, Math.max(1, keep));
    const audio = new Float32Array(frames.length * FRAME);
    frames.forEach((f, i) => audio.set(f, i * FRAME));
    const out = { type: 'end', audio, speechMs: this.speechMs, endedBy, trailingMs: this.silenceMs };
    const tooShort = this.speechMs < this.cfg.minSpeechMs;
    this.reset();
    return tooShort ? { type: 'discard' } : out;
  }
}
