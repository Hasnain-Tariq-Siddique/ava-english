// Makes the learner's recording about 8 times smaller (Opus in an Ogg file), so it reaches the AI sooner on mobile internet.
// Returns null when this phone cannot do it; the plain WAV file is used then.
const CRC = Uint32Array.from({ length: 256 }, (_, i) => { let r = i << 24; for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; return r >>> 0; });
const crc = b => { let c = 0; for (const x of b) c = ((c << 8) ^ CRC[((c >>> 24) ^ x) & 255]) >>> 0; return c; };

function page(packets, { granule, seq, flags = 0 }) {
  const lace = [];
  for (const p of packets) { let n = p.length; while (n >= 255) { lace.push(255); n -= 255; } lace.push(n); }
  const size = packets.reduce((a, p) => a + p.length, 0), out = new Uint8Array(27 + lace.length + size), v = new DataView(out.buffer);
  out.set([0x4f, 0x67, 0x67, 0x53, 0, flags]);              // OggS
  v.setUint32(6, granule >>> 0, true); v.setUint32(10, Math.floor(granule / 2 ** 32), true);
  v.setUint32(14, 0x41766121, true); v.setUint32(18, seq, true); out[26] = lace.length; out.set(lace, 27);
  let o = 27 + lace.length; for (const p of packets) { out.set(p, o); o += p.length; }
  v.setUint32(22, crc(out), true);
  return out;
}

// packets: Opus packets of 20 ms each
export function oggOpus(packets, { skip = 312, rate = 16000, samples48 = packets.length * 960 } = {}) {
  const head = new Uint8Array(19), h = new DataView(head.buffer), txt = s => Uint8Array.from(s, c => c.charCodeAt(0));
  head.set(txt('OpusHead')); head[8] = 1; head[9] = 1; h.setUint16(10, skip, true); h.setUint32(12, rate, true);
  const tags = new Uint8Array(19); tags.set(txt('OpusTags')); tags[8] = 3; tags.set(txt('Ava'), 12);
  const pages = [page([head], { granule: 0, seq: 0, flags: 2 }), page([tags], { granule: 0, seq: 1 })];
  for (let i = 0, seq = 2; i < packets.length; i += 50, seq++) {
    const last = i + 50 >= packets.length;
    pages.push(page(packets.slice(i, i + 50), { granule: last ? Math.min(packets.length * 960, samples48 + skip) : (i + 50) * 960, seq, flags: last ? 4 : 0 }));
  }
  const out = new Uint8Array(pages.reduce((a, p) => a + p.length, 0)); let o = 0;
  for (const p of pages) { out.set(p, o); o += p.length; }
  return out;
}

let can = null;
const CFG = { codec: 'opus', sampleRate: 16000, numberOfChannels: 1, bitrate: 32000 };
export async function encodeOpus(samples) {
  if (can === false || typeof AudioEncoder === 'undefined') return null;
  let enc, timer;
  try {
    can ??= !!(await AudioEncoder.isConfigSupported(CFG)).supported;
    if (!can) return null;
    const packets = []; let skip = 312;
    const work = new Promise((ok, no) => {
      enc = new AudioEncoder({ error: no, output: (c, m) => {
        const d = m?.decoderConfig?.description; if (d) { const b = ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d); if (b.length >= 12) skip = b[10] | (b[11] << 8); }
        const p = new Uint8Array(c.byteLength); c.copyTo(p); packets.push(p);
      } });
      enc.configure(CFG);
      const data = new AudioData({ format: 'f32', sampleRate: 16000, numberOfFrames: samples.length, numberOfChannels: 1, timestamp: 0, data: Float32Array.from(samples) });
      enc.encode(data); data.close();
      enc.flush().then(ok, no);
    });
    await Promise.race([work, new Promise((_, no) => (timer = setTimeout(() => no(new Error('slow')), 1500 + samples.length / 160)))]);
    return packets.length ? oggOpus(packets, { skip, samples48: samples.length * 3 }) : null;
  } catch { can = false; return null; }
  finally { clearTimeout(timer); try { enc?.close(); } catch { /* closed already */ } }
}
