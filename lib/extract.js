// Εξαγωγή κειμένου από σημειώσεις μαθήματος (pdf, docx, pptx, txt, md)
const fs = require('fs');
const path = require('path');

async function extractText(file) {
  const ext = path.extname(file).toLowerCase();
  if (ext === '.txt' || ext === '.md') return fs.readFileSync(file, 'utf8');
  if (ext === '.pdf') {
    const pdf = require('pdf-parse/lib/pdf-parse.js');
    const r = await pdf(fs.readFileSync(file));
    return r.text || '';
  }
  if (ext === '.docx') {
    const mammoth = require('mammoth');
    const r = await mammoth.extractRawText({ path: file });
    return r.value || '';
  }
  if (ext === '.pptx') {
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
      .sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1]) - parseInt(b.match(/(\d+)\.xml/)[1]));
    const out = [];
    for (const n of names) {
      const xml = await zip.files[n].async('string');
      const t = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(' ');
      out.push(t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
    }
    return out.join('\n\n');
  }
  throw new Error('Δεν υποστηρίζεται ο τύπος αρχείου ' + ext);
}

module.exports = { extractText };
