// Προληπτικοί τοπικοί έλεγχοι για συνηθισμένα προβλήματα κειμένων που γράφονται με AI:
// σχόλια προς τον χρήστη και κενά πεδία, κείμενο που κόπηκε, αγγλικές παράγραφοι, κείμενο χωρίς τόνους,
// αναφορές σε πίνακες/ενότητες που δεν υπάρχουν, πηγές που δεν χρησιμοποιούνται ή υπάρχουν δύο φορές.
const lines = (t) => String(t || '').split('\n');
const wordsGR = (t) => (String(t).match(/[\u0370-\u03FF\u1F00-\u1FFF]{6,}/g) || []);
const plain = (t) => String(t || '').replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, ' ');

const PLACEHOLDER = /(\[\s*(?:\.{2,}|…|όνομα|ονομα|εισάγ[εα]τε[^\]]*|συμπληρώστε[^\]]*|σχόλιο|παραπομπή|πηγή|χ+|υ+)\s*\]|\bTODO\b|lorem ipsum|\bXXX+\b|<[^>]{2,30}>)/i;
const META = /^(?:φυσικά|βεβαίως|ασφαλώς|εντάξει|ναι)[!,.]?\s+(?:ιδού|παρακάτω|εδώ|θα|μπορώ)|^ιδού\b|^παρακάτω (?:ακολουθεί|είναι|θα βρεις)|(?<![\p{L}])ως (?:μοντέλο|τεχνητή νοημοσύνη|γλωσσικό μοντέλο)\b|(?<![\p{L}])ως (?:ai|llm)\b|^(?:αν θέλεις|θα ήθελες|μπορώ να σε βοηθήσω|εδώ είναι το κείμενο)/iu;
const MDJUNK = /^\s*(```|~~~|-{3,}\s*$|\*{3,}\s*$|={3,}\s*$)/;

function hygieneChecks(sections, opts = {}) {
  const issues = [];
  const add = (i, category, quote, problem, fix, severity = 'low') => issues.push({ sectionIndex: i, category, quote, problem, fix, severity, source: 'local' });
  const sources = opts.sources || [];

  sections.forEach((s, i) => {
    const t = plain(s.text);
    const body = lines(t);
    // 1) Σχόλια προς τον χρήστη, κενά πεδία, υπολείμματα μορφοποίησης
    body.forEach((ln) => {
      const l = ln.trim(); if (!l) return;
      if (META.test(l.replace(/^[#*>\s]+/, ''))) add(i, 'ΥΠΟΛΕΙΜΜΑ AI', l.slice(0, 110), 'Σχόλιο προς τον χρήστη που δεν ανήκει στο κείμενο της εργασίας.', 'Διέγραψε αυτή τη γραμμή.', 'high');
      else if (PLACEHOLDER.test(l)) add(i, 'ΥΠΟΛΕΙΜΜΑ AI', (l.match(PLACEHOLDER) || [l])[0] + ' … ' + l.slice(0, 80), 'Κενό πεδίο ή σημείο που δεν συμπληρώθηκε.', 'Συμπλήρωσε το σημείο με πραγματικό περιεχόμενο ή αφαίρεσε τη φράση, χωρίς να επινοήσεις στοιχεία.', 'high');
      else if (MDJUNK.test(l)) add(i, 'ΥΠΟΛΕΙΜΜΑ AI', l.slice(0, 60), 'Υπόλειμμα μορφοποίησης (γραμμή διαχωρισμού ή μπλοκ κώδικα).', 'Διέγραψε τη γραμμή.');
    });
    // 2) Κείμενο που κόπηκε στη μέση
    const last = body.map((x) => x.trim()).filter(Boolean).pop() || '';
    if (last && !/^(\||#|[-•]|\d+[.)])/.test(last) && wordsCount(last) >= 4 && !/[.;!·»"')\]:…]$/.test(last)) {
      add(i, 'ΚΟΜΜΕΝΟ ΚΕΙΜΕΝΟ', last.slice(-100), 'Η ενότητα τελειώνει χωρίς τελεία, μάλλον το κείμενο κόπηκε στη μέση.', 'Ολοκλήρωσε την τελευταία πρόταση με λογικό τρόπο, χωρίς νέα στοιχεία, ή αφαίρεσέ την.', 'high');
    }
    // 2β) Χαρακτήρες άλλων αλφαβήτων μέσα σε λέξη (π.χ. εβραϊκά, κυριλλικά, κινεζικά) = χαλασμένη λέξη
    for (const w of t.match(/[\p{L}]*[\u0400-\u052F\u0590-\u06FF\u0900-\u1CFF\u3040-\u9FFF\uAC00-\uD7AF][\p{L}]*/gu) || []) add(i, 'ΓΛΩΣΣΑ', w, `Η λέξη «${w}» περιέχει χαρακτήρες άλλου αλφαβήτου (χαλασμένη λέξη).`, 'Ξαναγράψε τη λέξη σωστά στα ελληνικά.', 'high');
    // 3) Αγγλικές προτάσεις μέσα σε ελληνικό κείμενο
    for (const st of t.split(/(?<=[.;!])\s+|\n/)) {
      const x = st.trim(); if (!x || /^\s*\|/.test(x) || /https?:\/\//.test(x)) continue;
      const lat = (x.match(/[A-Za-z]{2,}/g) || []).length, gr = (x.match(/[\u0370-\u03FF\u1F00-\u1FFF]/g) || []).length;
      if (lat >= 7 && gr === 0) { add(i, 'ΓΛΩΣΣΑ', x.slice(0, 110), 'Πρόταση στα αγγλικά μέσα σε ελληνικό κείμενο.', 'Μετάφρασέ την στα ελληνικά (οι τεχνικοί όροι μπορούν να μείνουν με το αγγλικό τους όνομα σε παρένθεση).', 'med'); break; }
    }
    // 4) Κείμενο χωρίς τόνους
    const gw = wordsGR(t).filter((w) => w !== w.toUpperCase());
    if (gw.length >= 40) {
      const nt = gw.filter((w) => !/[άέήίόύώΐΰὰ-ᾟ]/.test(w)).length;
      if (nt / gw.length > 0.25) add(i, 'ΓΛΩΣΣΑ', '', `Στο ${Math.round((nt / gw.length) * 100)}% των λέξεων λείπουν οι τόνοι.`, 'Γράψε το κείμενο με σωστό μονοτονικό σύστημα, με τόνους σε όλες τις πολυσύλλαβες λέξεις. Μην αλλάξεις το νόημα.', 'med');
    }
    // 5) Αναφορές που δεν έχουν αντίκρισμα
    const tblRe = /(?:^|\n)\s*\|[^\n]*(?:\n\s*\|[^\n]*)*/g;
    const total = sections.reduce((a, x) => a + (String(x.text || '').match(tblRe) || []).length, 0);
    for (const m of t.matchAll(/Πίνακ(?:ας|α|ες)\s+(\d{1,2})/g)) {
      const n = +m[1];
      if (n > total) { const k = m.index; const a = Math.max(t.lastIndexOf('.', k - 1), t.lastIndexOf('\n', k - 1)) + 1; add(i, 'ΑΝΥΠΟΣΤΑΤΟ', t.slice(a, k + 60).trim().slice(0, 130), `Αναφορά στον Πίνακα ${n}, ενώ στην εργασία υπάρχουν ${total} πίνακες.`, `Αφαίρεσε την αναφορά στον Πίνακα ${n} ή διόρθωσέ την. Μην προσθέσεις πίνακα.`, 'med'); break; }
    }
    for (const m of t.matchAll(/(?:ενότητα|κεφάλαιο)\s+(\d{1,2})(?![\d.,]*\s*%)/gi)) {
      if (+m[1] > sections.length || +m[1] < 1) { const k = m.index; add(i, 'ΔΟΜΗ', t.slice(Math.max(0, k - 40), k + 40).replace(/\s+/g, ' ').trim(), `Αναφορά στην ενότητα ${m[1]}, ενώ η εργασία έχει ${sections.length} ενότητες.`, 'Διόρθωσε ή αφαίρεσε την αναφορά στον αριθμό ενότητας.'); break; }
    }
  });

  // 6) Τίτλοι ενοτήτων: κενοί ή διπλοί
  const seen = new Map();
  sections.forEach((s, i) => {
    const h = String(s.heading || '').toLowerCase().replace(/[\d.\s:·\-–—]+/g, ' ').trim();
    if (!h) add(i, 'ΕΛΕΓΧΟΣ', '', 'Η ενότητα δεν έχει τίτλο.', 'Δώσε τίτλο στην ενότητα.');
    else if (seen.has(h)) add(i, 'ΕΛΕΓΧΟΣ', '', `Ο τίτλος της ενότητας είναι ίδιος με της ενότητας ${seen.get(h) + 1}.`, 'Άλλαξε έναν από τους δύο τίτλους ή ένωσε τις ενότητες.');
    else seen.set(h, i);
  });

  // 7) Πηγές: δεν αναφέρονται πουθενά, διπλές, ή μία πηγή κρατά σχεδόν όλες τις παραπομπές
  if (sources.length) {
    const cited = {}; let total = 0;
    sections.forEach((s) => { for (const m of String(s.text || '').matchAll(/\[(\d{1,3}(?:\s*[,;–-]\s*\d{1,3})*)\]/g)) (m[1].match(/\d+/g) || []).forEach((x) => { cited[+x] = (cited[+x] || 0) + 1; total++; }); });
    const unused = sources.map((_, k) => k + 1).filter((n) => !cited[n]);
    if (total && unused.length) add(0, 'ΕΛΕΓΧΟΣ', '', `${unused.length} πηγές μπαίνουν στη βιβλιογραφία χωρίς να αναφέρονται στο κείμενο (${unused.slice(0, 8).map((n) => '[' + n + ']').join(' ')}${unused.length > 8 ? '…' : ''}).`, 'Ξετσέκαρε τις πηγές που δεν χρειάζονται στο βήμα «Έρευνα», ή ζήτησε να αναφερθούν όπου στηρίζουν πραγματικά κάτι.');
    const key = (s) => (s.doi || s.title || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 70);
    const dup = new Map(); sources.forEach((s, k) => { const x = key(s); if (!x) return; if (dup.has(x)) add(0, 'ΕΛΕΓΧΟΣ', '', `Η πηγή [${k + 1}] φαίνεται ίδια με την [${dup.get(x) + 1}].`, 'Ξετσέκαρε τη μία στο βήμα «Έρευνα».'); else dup.set(x, k); });
    const top = Object.entries(cited).sort((a, b) => b[1] - a[1])[0];
    if (top && sources.length >= 4 && total >= 8 && top[1] / total > 0.5) add(0, 'ΕΛΕΓΧΟΣ', '', `Η πηγή [${top[0]}] κρατά το ${Math.round((top[1] / total) * 100)}% των παραπομπών. Ο διορθωτής μπορεί να το δει ως στενή βάση.`, 'Στήριξε μερικούς ισχυρισμούς και σε άλλες πηγές, όπου πραγματικά ταιριάζουν.');
  }
  return issues;
}
function wordsCount(t) { return (String(t).match(/[\p{L}\p{N}]+/gu) || []).length; }

module.exports = { hygieneChecks };
