// Τοπικός φάκελος βιβλιογραφίας: BibTeX (Zotero/Word), περιλήψεις και ανοιχτά PDF των άρθρων που χρησιμοποιήθηκαν
const fs = require('fs');
const path = require('path');
const { safeName } = require('./common');

const esc = (s) => String(s || '').replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim();

function bibtex(s, i) {
  const first = (s.authors && s.authors[0] ? s.authors[0].split(/[ ,]/)[0] : 'Anon').replace(/[^A-Za-z]/g, '') || 'Anon';
  const key = `${first}${s.year || ''}_${i + 1}`;
  return `@article{${key},\n  title = {${esc(s.title)}},\n  author = {${(s.authors || []).map(esc).join(' and ')}},\n  journal = {${esc(s.journal)}},\n  year = {${s.year || ''}},\n  doi = {${esc(s.doi)}},\n  url = {${esc(s.uri)}}\n}\n`;
}

async function exportBibliography(folder, sources) {
  const sch = sources.filter((s) => s.kind === 'scholar');
  if (!sch.length) return null;
  const dir = path.join(folder, 'Βιβλιογραφία');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'βιβλιογραφία.bib'), sch.map(bibtex).join('\n'), 'utf8');
  fs.writeFileSync(path.join(dir, 'Περιλήψεις.md'), sch.map((s, i) =>
    `## ${i + 1}. ${s.title}\n${s.citation}\n\n${s.abstract}\n`).join('\n'), 'utf8');
  let pdfs = 0;
  for (const s of sch) {
    if (pdfs >= 5 || !s.oaPdf) continue;
    try {
      const res = await fetch(s.oaPdf, { headers: { 'User-Agent': 'VoithosErgasion/1.0' }, signal: AbortSignal.timeout(30000) });
      const type = res.headers.get('content-type') || '';
      const len = parseInt(res.headers.get('content-length') || '0', 10);
      if (!res.ok || !/pdf/i.test(type) || len > 20e6) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > 20e6 || buf.slice(0, 4).toString() !== '%PDF') continue;
      fs.mkdirSync(path.join(dir, 'PDF'), { recursive: true });
      fs.writeFileSync(path.join(dir, 'PDF', safeName(`${(s.authors && s.authors[0]) || 'Anon'} ${s.year || ''} ${s.title}`).slice(0, 90) + '.pdf'), buf);
      pdfs++;
    } catch {}
  }
  return { dir, count: sch.length, pdfs };
}

module.exports = { exportBibliography, bibtex };
