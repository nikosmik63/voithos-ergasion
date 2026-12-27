'use strict';
// Αναγνώριση αριθμημένων ερωτήσεων μέσα στις οδηγίες του εκπαιδευτή (π.χ. «1.Ποιες είναι …;»)
function extractQuestions(text) {
  const out = [];
  const t = String(text || '').replace(/\r/g, '');
  const re = /(?:^|\n|\s)(\d{1,2})\s*[.)]\s*([^\n]*?[;?;])(?=\s*(?:\n|\s\d{1,2}\s*[.)]|$))/g;
  let m; let expect = 1;
  while ((m = re.exec(t))) {
    const n = +m[1]; const q = m[2].replace(/\s+/g, ' ').trim();
    if (n === expect && q.length >= 8) { out.push(q); expect++; }
  }
  return out.length >= 2 ? out : [];
}
const cleanHeading = (q) => String(q).replace(/[;?;]\s*$/, '').replace(/^\s*(?:Τι|Ποια|Ποιες|Ποιος|Ποιοι|Πώς|Γιατί)\b/, (w) => w).trim();
// Έκταση από τις οδηγίες: «4–6 σελίδες» → 5, «έως 8 σελίδες» → 8
function localPages(text) {
  const t = String(text || '');
  let m = /(\d{1,2})\s*(?:[–—-]|έως|εως|με|ως)\s*(\d{1,2})\s*σελίδ/i.exec(t);
  if (m && +m[2] >= +m[1]) return Math.round((+m[1] + +m[2]) / 2);
  m = /(?:έως|εως|μέχρι|μεχρι|το πολύ|τουλάχιστον|περίπου)\s*(\d{1,2})\s*σελίδ/i.exec(t) || /(\d{1,2})\s*σελίδ/i.exec(t);
  return m && +m[1] >= 2 && +m[1] <= 40 ? +m[1] : null;
}
module.exports = { extractQuestions, cleanHeading, localPages };
