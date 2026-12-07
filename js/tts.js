// Speech output with the phone's built-in voices (free, on-device). Sentence queue + interrupt.

export function splitSentences(buf) {
  const parts = buf.split(/(?<=[.!?])\s+/);
  if (parts.length === 1) return [[], buf];
  return [parts.slice(0, -1).filter(s => s.trim()), parts[parts.length - 1]];
}

export class Voice {
  constructor() {
    this.synth = window.speechSynthesis;
    this.queue = [];
    this.speaking = false;
    this.voice = null;
    this.rate = 1;
    this.onIdle = null;
    this.onStart = null;
    this.lang = 'en-US';      // language Ava speaks (BCP-47); voices are filtered to it
  }

  static voices(tag = 'en-US') {
    const base = tag.slice(0, 2).toLowerCase();
    return (window.speechSynthesis?.getVoices() || []).filter(v => v.lang.replace('_', '-').toLowerCase().split('-')[0] === base);
  }
  voices() { return Voice.voices(this.lang); }

  pick(uri) {
    const vs = Voice.voices(this.lang), tag = this.lang.toLowerCase();
    this.voice = vs.find(v => v.voiceURI === uri) ||
      vs.find(v => v.lang.replace('_', '-').toLowerCase() === tag && /natural|neural|google|samantha|aria|jenny/i.test(v.name)) ||
      vs.find(v => /natural|neural|google us english|samantha|aria|jenny/i.test(v.name)) ||
      vs.find(v => v.lang.replace('_', '-').toLowerCase() === tag) || vs[0] || null;
    return this.voice;
  }

  get busy() { return this.speaking || this.queue.length > 0; }

  say(text, front = false) {
    if (!this.synth || !text.trim()) return;
    front ? this.queue.unshift(text) : this.queue.push(text);
    if (!this.speaking) this.next();
  }

  next() {
    const text = this.queue.shift();
    if (!text) { this.speaking = false; this.onIdle?.(); return; }
    this.speaking = true;
    const u = new SpeechSynthesisUtterance(text);
    if (this.voice) u.voice = this.voice;
    u.lang = this.voice?.lang || this.lang;
    u.rate = this.rate;
    let started = false;
    u.onstart = () => { started = true; this.onStart?.(text); };
    u.onend = u.onerror = () => { if (this.cur === u) this.next(); };
    this.cur = u;
    this.synth.speak(u);
    // Android sometimes never fires onend: watchdog based on text length
    clearTimeout(this.wd);
    this.wd = setTimeout(() => { if (this.cur === u && this.speaking && !this.synth.speaking) this.next(); },
      2500 + text.length * 120 / this.rate);
    if (!started && this.synth.paused) this.synth.resume();
  }

  stop() {
    this.queue = [];
    this.cur = null;
    clearTimeout(this.wd);
    this.synth?.cancel();
    if (this.speaking) { this.speaking = false; this.onIdle?.(); }
  }
}
