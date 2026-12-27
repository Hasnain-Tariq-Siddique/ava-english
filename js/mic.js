// Continuous microphone → 16 kHz frames → Segmenter. Browser-only.
import { FRAME, Segmenter } from './vad.js';
import { resample } from './wav.js';

const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) { const ch = inputs[0] && inputs[0][0]; if (ch) this.port.postMessage(ch.slice(0)); return true; }
}
registerProcessor('tap', Tap);`;

export class Mic {
  constructor({ onStart, onEnd, onLevel, pauseMs = 1500, maxS = 90 } = {}) {
    this.onStart = onStart; this.onEnd = onEnd; this.onLevel = onLevel;
    this.seg = new Segmenter({ endSilenceMs: pauseMs, maxUtteranceS: maxS });
    this.muted = true;
    this.rest = new Float32Array(0);
    this.listenAt = 0;
    this.speechStartAt = null;
  }

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    await this.ctx.resume();
    const src = this.ctx.createMediaStreamSource(this.stream);
    const rate = this.ctx.sampleRate;
    const feed = data => this.feed(resample(data, rate, 16000));
    if (this.ctx.audioWorklet) {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await this.ctx.audioWorklet.addModule(url);
      this.node = new AudioWorkletNode(this.ctx, 'tap');
      this.node.port.onmessage = e => feed(e.data);
      src.connect(this.node);
    } else { // old Safari
      this.node = this.ctx.createScriptProcessor(4096, 1, 1);
      this.node.onaudioprocess = e => feed(e.inputBuffer.getChannelData(0).slice(0));
      src.connect(this.node);
      this.node.connect(this.ctx.destination);
    }
  }

  setPause(ms) { this.seg.cfg.endSilenceMs = ms; }
  setMax(s) { this.seg.cfg.maxUtteranceS = s; }

  // mode: talk (the learner's turn), think or ava (only listening for an interruption). keep: do not lose what is being heard now
  listen({ mode = 'talk', keep = false } = {}) {
    if (keep && !this.muted) { if (!this.seg.inSpeech) this.seg.mode = mode; return; }
    this.seg.mode = mode; this.seg.cfg.maybeMs = this.onMaybe ? 450 : 0; this.seg.reset(); this.rest = new Float32Array(0); this.muted = false; this.listenAt = performance.now(); this.speechStartAt = null; }
  mute() { this.muted = true; this.seg.reset(); }
  // the sentence is finished: half of the learner's own waiting time is enough
  endSoon(id) { this.seg.endSoon(id, Math.max(600, this.seg.cfg.endSilenceMs / 2)); }

  finishNow() {
    const r = this.seg.finish('button');
    if (r && r.type === 'end') { this.muted = true; this.onEnd?.(r); return true; }
    return false;
  }

  feed(x) {
    if (this.muted) { let s = 0; for (const v of x) s += v * v; this.onLevel?.(Math.sqrt(s / (x.length || 1))); return; }
    const data = new Float32Array(this.rest.length + x.length);
    data.set(this.rest); data.set(x, this.rest.length);
    let i = 0;
    for (; i + FRAME <= data.length; i += FRAME) {
      const r = this.seg.process(data.subarray(i, i + FRAME).slice());
      this.onLevel?.(this.seg.level);
      if (!r) continue;
      if (r.type === 'start') { this.speechStartAt = performance.now() - 180; this.onStart?.(); }
      else if (r.type === 'maybe') this.onMaybe?.(r);
      else if (r.type === 'discard') this.onDiscard?.();
      else if (r.type === 'end') { this.muted = true; this.rest = new Float32Array(0); this.onEnd?.(r); return; }
    }
    this.rest = data.slice(i);
  }

  close() {
    this.muted = true;
    try { this.node?.disconnect(); } catch {}
    this.stream?.getTracks().forEach(t => t.stop());
    this.ctx?.close();
  }
}
