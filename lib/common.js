// Κοινές βοηθητικές συναρτήσεις για Word/PowerPoint
const MARK = /\[\[ΕΛΕΓΧΟΣ:\s*([^\]]*)\]\]/g;

function cleanText(t) {
  return String(t || '').replace(/\*\*/g, '').replace(/^#+\s*/gm, '').replace(/\r/g, '').trim();
}

// Αφαιρεί από το κείμενο ενότητας ό,τι δεν ανήκει εκεί: επανάληψη του τίτλου, εξώφυλλο, πίνακας περιεχομένων, στοιχεία σπουδαστή
function sanitizeSection(text, heading) {
  const norm = (s) => String(s).toLowerCase().replace(/[\d\s.:·\-–—]+/g, ' ').replace(/[άα]/g, 'α').trim();
  const h = norm(heading || '');
  const junk = [/^(σχολη ανωτερης|σαεκ\b|εργασια:|σπουδαστ[ήη]ς:|ονοματεπ[ώω]νυμο:|εξ[άα]μηνο:|ημερομην[ίι]α:|εκπαιδευτ[ήη]ς:)/i, /^(π[ίι]νακας περιεχομ[έε]νων|περιεχ[όο]μενα)\s*$/i, /^\s*1\.\s+\S.*\s2\.\s+\S.*\s3\.\s+/];
  const paras = String(text || '').replace(/\r/g, '').trim().split(/\n\s*\n/).map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean));
  const kept = [];
  paras.forEach((lines, pi) => {
    const bare = (l) => String(l).replace(/^#+\s*/, '').replace(/\*\*/g, '');
    while (lines.length && h && norm(bare(lines[0])) === h) lines.shift();
    if (!lines.length) return;
    if (lines.some((l) => junk.some((r) => r.test(bare(l))))) return;
    kept.push(lines.join('\n'));
  });
  return kept.join('\n\n').trim();
}

// Σπάει σε παραγράφους, υπότιτλους, κουκκίδες, αριθμημένες λίστες και πίνακες.
// Κάθε block έχει text (καθαρό) και md (με **έντονα** αν υπάρχουν) για το Word.
function blocks(text) {
  const out = [];
  const raw0 = String(text || '').replace(/\r/g, '').trim();
  const strip = (t) => t.replace(/\*\*/g, '').replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:]|$)/g, '$1$2');
  for (const raw of raw0.split(/\n\s*\n/)) {
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    // υπότιτλοι: «## Τίτλος», «### Τίτλος» ή γραμμή ολόκληρη σε **έντονα** χωρίς τελεία
    const isSub = (l) => /^#{2,4}\s+\S/.test(l) || (/^\*\*[^*]{3,80}\*\*:?$/.test(l) && !/[.;]$/.test(l.replace(/\*\*:?$/, '')));
    const rest = [];
    lines.forEach((l) => {
      if (isSub(l)) { if (rest.length) { flush(rest.splice(0)); } out.push({ type: 'sub', text: strip(l.replace(/^#+\s*/, '')).replace(/:$/, '').trim() }); }
      else if (/^#\s+\S/.test(l)) { /* τίτλος ενότητας: αγνοείται */ }
      else rest.push(l);
    });
    if (rest.length) flush(rest);
  }
  function flush(lines) {
    if (lines.length >= 2 && lines.every((l) => l.startsWith('|'))) {
      const rows = lines.filter((l) => !/^\|[\s:|-]+\|?$/.test(l))
        .map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => strip(c.trim())));
      if (rows.length >= 2) { out.push({ type: 'table', rows }); return; }
    }
    if (lines.every((l) => /^[-•*]\s+/.test(l))) {
      lines.forEach((l) => { const m = l.replace(/^[-•*]\s+/, ''); out.push({ type: 'bullet', text: strip(m), md: m }); });
    } else if (lines.every((l) => /^\d{1,2}[.)]\s+/.test(l))) {
      lines.forEach((l, i) => { const m = l.replace(/^\d{1,2}[.)]\s+/, ''); out.push({ type: 'num', n: i + 1, text: strip(m), md: m }); });
    } else {
      const m = lines.join(' ');
      out.push({ type: 'p', text: strip(m), md: m });
    }
  }
  return out;
}

// Χωρίζει «**έντονο**» και «*πλάγιο*» τμήματα: [{text, bold, italics}]
function splitBold(md) {
  const parts = []; const re = /\*\*([^*]+)\*\*|(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:]|$)/g; let last = 0, m;
  const push = (text, bold, italics) => { if (text) parts.push({ text, bold, italics }); };
  while ((m = re.exec(md))) {
    if (m[1] !== undefined) { push(md.slice(last, m.index), false, false); push(m[1], true, false); }
    else { push(md.slice(last, m.index) + m[2], false, false); push(m[3], false, true); }
    last = m.index + m[0].length;
  }
  push(md.slice(last), false, false);
  return parts;
}

// Χωρίζει ένα κείμενο σε κομμάτια {text, check}
function splitMarks(text) {
  const parts = [];
  let last = 0, m;
  const re = new RegExp(MARK.source, 'g');
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index), check: false });
    parts.push({ text: '⚠ ΕΛΕΓΧΟΣ: ' + m[1].trim(), check: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), check: false });
  return parts;
}

function collectChecks(sections) {
  const list = [];
  sections.forEach((s) => {
    const re = new RegExp(MARK.source, 'g');
    let m;
    while ((m = re.exec(s.text || ''))) list.push({ section: s.heading, note: m[1].trim() });
  });
  return list;
}

function safeName(s) {
  return String(s || 'ergasia').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60) || 'ergasia';
}

function fit(w, h, maxW, maxH, exact) {
  const r = Math.min(maxW / w, maxH / h);
  return exact ? { w: w * r, h: h * r } : { w: Math.round(w * r), h: Math.round(h * r) };
}

// ---- Παραπομπές: έγκυρες μόνο προς πραγματικές πηγές, χωρίς επανάληψη σε κάθε πρόταση, νέα αρίθμηση ----
const CITE = /\s?\[(\d+(?:\s*[,;–-]\s*\d+)*)\]/g;
function parseNums(t) { return t.split(/[,;–-]/).map((x) => parseInt(x, 10)).filter((n) => n > 0); }

function processCitations(sections, sources) {
  const N = sources.length;
  const stats = { removedInvalid: 0, collapsed: 0 };
  // 1) καθάρισμα ανά παράγραφο
  const cleaned = sections.map((s) => {
    const paras = String(s.text || '').split(/\n\s*\n/).map((para) => {
      const toks = [];
      let m; const re = new RegExp(CITE.source, 'g');
      while ((m = re.exec(para))) {
        const nums = [...new Set(parseNums(m[1]))].filter((n) => n <= N);
        toks.push({ i: m.index, len: m[0].length, key: nums.sort((a, b) => a - b).join(','), nums, raw: m[0] });
      }
      if (!toks.length) return para;
      // κρατάμε μόνο το τελευταίο μιας ακολουθίας ίδιων παραπομπών
      let out = '', last = 0;
      toks.forEach((t, k) => {
        out += para.slice(last, t.i); last = t.i + t.len;
        const next = toks[k + 1];
        if (!t.nums.length) { stats.removedInvalid++; return; }
        if (next && next.key === t.key) { stats.collapsed++; return; }
        out += ' [' + t.nums.join(', ') + ']';
      });
      return out + para.slice(last);
    });
    return { ...s, text: paras.join('\n\n') };
  });
  // 2) νέα αρίθμηση με σειρά εμφάνισης
  const map = new Map(); const order = [];
  cleaned.forEach((s) => { let m; const re = new RegExp(CITE.source, 'g');
    while ((m = re.exec(s.text))) parseNums(m[1]).forEach((n) => { if (!map.has(n)) { map.set(n, order.length + 1); order.push(n); } }); });
  const renum = cleaned.map((s) => ({ ...s, text: s.text.replace(new RegExp(CITE.source, 'g'), (all, g) =>
    ' [' + [...new Set(parseNums(g).map((n) => map.get(n)))].sort((a, b) => a - b).join(', ') + ']') }));
  const used = order.map((n) => sources[n - 1]);
  stats.uncited = N - used.length;
  return { sections: renum, sources: used, stats };
}

module.exports = {
  splitBold, sanitizeSection, processCitations, blocks, splitMarks, collectChecks, cleanText, safeName, fit };
