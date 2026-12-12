// Reads the text out of a job description or CV file on the phone: .txt .md .docx and most .pdf files.
// Everything happens on the phone. When a PDF keeps its text in a form we cannot read, we say so
// and the learner pastes the text instead.

const latin1 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };

async function inflate(bytes, format) {
  const ds = new DecompressionStream(format);
  const out = new Response(new Blob([bytes]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decodeXml = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);

// docx is a zip file; the text is in word/document.xml
export async function docxText(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This Word file looks damaged.');
  let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true);
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    if (name === 'word/document.xml') {
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true);
      const raw = u8.subarray(start, start + csize);
      const xml = new TextDecoder().decode(method === 8 ? await inflate(raw, 'deflate-raw') : raw);
      return decodeXml(xml.replace(/<w:tab\/>/g, ' ').replace(/<\/w:p>/g, '\n').replace(/<w:br\/>/g, '\n').replace(/<[^>]+>/g, ''))
        .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error('No text found in this Word file.');
}

// pdf: unpack the page streams and read the text drawing commands
function pdfStrings(content) {
  content = content.replace(/\/(Lang|ActualText|Alt|E)\s*\((?:\\.|[^\\)])*\)/g, '');   // tags, not page text
  // a new line starts only when the text moves up or down the page (Word draws a line in many small pieces)
  let out = '', y = 0, lastY = null, m;
  const N = '(-?[\\d.]+)\\s+';
  const re = new RegExp(`\\((?:\\\\.|[^\\\\)])*\\)|<[0-9A-Fa-f\\s]+>|${N.repeat(5)}(-?[\\d.]+)\\s+Tm\\b|${N}(-?[\\d.]+)\\s+T[dD]\\b|T\\*|'|"`, 'g');
  const put = txt => {
    if (lastY !== null && Math.abs(y - lastY) > 1) out += '\n';
    lastY = y; out += txt;
  };
  while ((m = re.exec(content))) {
    const t = m[0];
    if (m[6] !== undefined) y = parseFloat(m[6]);                 // Tm sets the position
    else if (m[8] !== undefined) y += parseFloat(m[8]);           // Td moves it
    else if (t[0] === '(') put(t.slice(1, -1).replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (x, e) => ({ n: '\n', r: '', t: ' ', b: '', f: '', '(': '(', ')': ')', '\\': '\\' }[e] ?? String.fromCharCode(parseInt(e, 8)))));
    else if (t[0] === '<') {
      const h = t.slice(1, -1).replace(/\s/g, ''); let s = '';
      if (h.length % 4 === 0 && /^(00[0-9a-f]{2})+$/i.test(h)) for (let i = 0; i < h.length; i += 4) s += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
      else if (h.length % 2 === 0) for (let i = 0; i < h.length; i += 2) { const c = parseInt(h.slice(i, i + 2), 16); if (c >= 32 && c < 127) s += String.fromCharCode(c); }
      put(s);
    } else { out += '\n'; lastY = null; }                         // T* ' " go to the next line
  }
  return out;
}
export async function pdfText(buf) {
  const s = latin1(new Uint8Array(buf));
  let text = '', i = 0;
  while ((i = s.indexOf('stream', i)) >= 0) {
    let start = i + 6; if (s[start] === '\r') start++; if (s[start] === '\n') start++;
    const end = s.indexOf('endstream', start); if (end < 0) break;
    const dict = s.slice(Math.max(0, i - 400), i);
    const d = dict.slice(dict.lastIndexOf('<<'));
    if (!/\/(Image|FontFile|Metadata|XRef|ObjStm|Length1|Length2)\b/.test(d)) {
      let e = end; while (e > start && (s[e - 1] === '\n' || s[e - 1] === '\r')) e--;   // the line break before endstream is not data
      let bytes = new Uint8Array(buf, start, e - start);
      try {
        if (/FlateDecode/.test(d)) bytes = await inflate(bytes, 'deflate');
        const c = latin1(bytes);
        if (/\bBT\b/.test(c)) text += pdfStrings(c) + '\n';
      } catch { /* a stream we cannot open */ }
    }
    i = end + 9;
  }
  return text.replace(/[^\S\n]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

// readable enough to send to the AI?
export function looksReadable(t) {
  const letters = (t.match(/[A-Za-z]/g) || []).length;
  return t.length >= 120 && letters / t.length > 0.5 && (t.match(/[A-Za-z]{3,}/g) || []).length >= 25;
}

export async function fileText(file) {
  const name = (file.name || '').toLowerCase();
  if (file.size > 15e6) throw new Error('This file is too big. Paste the text instead.');
  let t;
  if (name.endsWith('.docx')) t = await docxText(await file.arrayBuffer());
  else if (name.endsWith('.pdf') || file.type === 'application/pdf') t = await pdfText(await file.arrayBuffer());
  else if (name.endsWith('.doc')) throw new Error('Old Word files cannot be read. Save it as .docx or PDF, or paste the text.');
  else t = (await file.text()).trim();
  if (!looksReadable(t)) throw new Error('Could not read the text in this file. Open it, copy all the text and paste it here.');
  return t.slice(0, 20000);
}
