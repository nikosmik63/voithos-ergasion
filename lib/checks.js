// Τοπικοί (δωρεάν) έλεγχοι ποιότητας κειμένου
const ABS = ['χωρίς παρενέργειες', 'απόλυτα ασφαλ', 'εγγυάται', 'αδιαπραγμάτευτ', 'εξαιρετικά', 'κορυφαία προτεραιότητα', '100%', 'πάντοτε', 'ποτέ δεν', 'απολύτως', 'αναμφίβολα', 'αναντικατάστατ'];
const CLICHE = ['στη σημερινή εποχή', 'στις μέρες μας', 'αξίζει να σημειωθεί', 'συμπερασματικά', 'αποτελεί ένα εξαιρετικά', 'ουσιαστικά', 'αποτελεί απαραίτητο εφόδιο', 'στην παρούσα εργασία παρουσιάζουμε', 'παίζει καθοριστικό ρόλο', 'καθημερινή κλινική πράξη'];
const FAKE_HINT = /(νοσοκομεί|Πανεπιστήμι|ΚΑΤ\b|Ευαγγελισμ|ΙΚΑ|ΕΟΠΥΥ|Cochrane|WHO|ΠΟΥ\b)/;

const words = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 3);
const sentences = (t) => String(t).split(/(?<=[.!;·])\s+/).map((x) => x.trim()).filter((x) => x.length > 40);

const plain = (t) => String(t || '').replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, ' ').replace(/[*#|]/g, ' ');
const wc = (t) => (plain(t).replace(/\s?\[\d+(?:\s*[,;–-]\s*\d+)*\]/g, ' ').match(/[\p{L}\p{N}]+/gu) || []).length;
const GR = /[\u0370-\u03FF\u1F00-\u1FFF]/, LAT = /[A-Za-z]/;

// Αυτόματες, ασφαλείς διορθώσεις μορφής (χωρίς AI): διπλά κενά, κενά πριν/μετά τα σημεία στίξης, διπλές λέξεις, λατινικά γράμματα μέσα σε ελληνικές λέξεις
const LAT2GR = { A: 'Α', B: 'Β', E: 'Ε', Z: 'Ζ', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', Y: 'Υ', X: 'Χ', a: 'α', o: 'ο', v: 'ν', u: 'υ', i: 'ι', k: 'κ', p: 'ρ', n: 'η', x: 'χ' };
function cleanText(text) {
  let n = 0; const cnt = (re, rep) => (s) => s.replace(re, (...a) => { const r = typeof rep === 'function' ? rep(...a) : rep.replace(/\$(\d)/g, (_, d) => a[+d] || ''); if (r !== a[0]) n++; return r; });
  const steps = [
    cnt(/[ \t]{2,}/g, ' '),
    cnt(/ +([,.;:!·)])(?!\d)/g, '$1'),
    cnt(/([,;·!])(?=[\p{L}])/gu, '$1 '),
    cnt(/(?<=[\p{L}\p{N}])\.(?=[\p{Lu}])/gu, '. '),
    cnt(/\(\s+/g, '('),
    cnt(/(?<!\.)\.\.(?!\.)/g, '.'),
    cnt(/,{2,}/g, ','),
    cnt(/;{2,}/g, ';'),
    cnt(/(^|[^\p{L}\p{N}])([\p{L}]{3,})(\s+)\2(?![\p{L}])/giu, (m, a, w) => a + w),
    cnt(/[\p{L}]*[\u0370-\u03FF][\p{L}]*/gu, (w) => { const lat = w.match(/[A-Za-z]/g) || []; const gr = (w.match(/[\u0370-\u03FF\u1F00-\u1FFF]/g) || []).length; return lat.length && lat.length <= 2 && gr >= 3 && lat.every((c) => LAT2GR[c]) ? w.replace(/[A-Za-z]/g, (c) => LAT2GR[c]) : w; })
  ];
  const out = String(text || '').split('\n').map((line) => (/^\s*\|/.test(line) ? line : steps.reduce((s, f) => f(s), line))).join('\n');
  return { text: out, changes: n };
}

const sentOf = (t, k) => { const a = Math.max(t.lastIndexOf('.', k - 1), t.lastIndexOf(';', k - 1), t.lastIndexOf('\n', k - 1)); let b = t.slice(k).search(/[.;!]\s|\n/); b = b < 0 ? t.length : k + b + 1; return t.slice(a + 1, b).trim(); };

function localChecks(sections, nSources, limits, opts) {
  const issues = [];
  const add = (i, category, quote, problem, fix) => issues.push({ sectionIndex: i, category, quote, problem, fix, source: 'local', severity: category === 'ΑΝΥΠΟΣΤΑΤΟ' || category === 'ΕΠΑΝΑΛΗΨΗ' ? 'med' : 'low' });
  sections.forEach((s, i) => {
    const t = String(s.text || '');
    const low = t.toLowerCase();
    ABS.forEach((w) => { const k = low.indexOf(w); if (k >= 0) add(i, 'ΥΠΕΡΒΟΛΗ', t.slice(Math.max(0, k - 30), k + 50).replace(/\n/g, ' '), `Απόλυτη διατύπωση («${w}») που δύσκολα στηρίζεται.`, 'Αντικατάστησέ τη με πιο μετρημένη, ακριβή διατύπωση.'); });
    CLICHE.forEach((w) => { const k = low.indexOf(w); if (k >= 0) add(i, 'ΓΛΩΣΣΑ', t.slice(Math.max(0, k - 20), k + 50).replace(/\n/g, ' '), `Κλισέ έκφραση («${w}»).`, 'Γράψε το πιο συγκεκριμένα και πιο απλά.'); });
    if (nSources === 0 && /\[\d+/.test(t)) add(i, 'ΑΝΥΠΟΣΤΑΤΟ', '[n]', 'Υπάρχουν παραπομπές ενώ δεν υπάρχουν πηγές.', 'Αφαίρεσε τις παραπομπές (θα αφαιρεθούν και αυτόματα στο τέλος).');
    const sec = String(s.heading || '').toLowerCase();
    if (!/εισαγωγ|συμπερασμ/.test(sec) && nSources > 0 && !/\[\d+/.test(t)) add(i, 'ΑΝΥΠΟΣΤΑΤΟ', '', 'Η ενότητα δεν έχει καμία παραπομπή.', 'Πρόσθεσε παραπομπές στις πηγές όπου στηρίζονται τα στοιχεία.');
    if (FAKE_HINT.test(t) && !/\[\d+/.test(t) && !/εισαγωγ|συμπερασμ/.test(sec)) add(i, 'ΑΝΥΠΟΣΤΑΤΟ', (t.match(FAKE_HINT) || [''])[0], 'Αναφέρονται συγκεκριμένοι φορείς ή ιδρύματα χωρίς παραπομπή.', 'Έλεγξε αν προκύπτει από πηγή· αλλιώς γενίκευσε ή αφαίρεσέ το.');
  });
  // επαναλήψεις μεταξύ ενοτήτων
  const sents = [];
  sections.forEach((s, i) => sentences(s.text).forEach((x) => sents.push({ i, x, w: new Set(words(x)) })));
  const seen = new Set();
  for (let a = 0; a < sents.length; a++) for (let b = a + 1; b < sents.length; b++) {
    if (sents[a].i === sents[b].i || sents[a].w.size < 6) continue;
    let inter = 0; sents[a].w.forEach((w) => { if (sents[b].w.has(w)) inter++; });
    const j = inter / (sents[a].w.size + sents[b].w.size - inter);
    const key = sents[b].i + '|' + sents[a].x.slice(0, 30);
    if (j > 0.55 && !seen.has(key)) { seen.add(key); add(sents[b].i, 'ΕΠΑΝΑΛΗΨΗ', sents[b].x.slice(0, 110), `Ίδια ιδέα με την ενότητα ${sents[a].i + 1}.`, 'Αφαίρεσε ή συντόμευσε την επανάληψη, χωρίς να χαθεί η ροή.'); }
  }
  // πρόσθετα φίλτρα: παραπομπές, αριθμοί, μήκος, δομή, ορθογραφία που δεν διορθώνεται αυτόματα
  const lens = sections.map((s) => wc(s.text)); const avg = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
  const total = lens.reduce((a, b) => a + b, 0); const lim = limits || {};
  sections.forEach((s, i) => {
    const t = String(s.text || ''); const sec = String(s.heading || '').toLowerCase();
    const high = (c, q, p, f) => { add(i, c, q, p, f); issues[issues.length - 1].severity = 'high'; };
    const low = (c, q, p, f) => { add(i, c, q, p, f); issues[issues.length - 1].severity = 'low'; };
    for (const m of t.matchAll(/\[(\d{1,3})(?:\s*[,;–-]\s*(\d{1,3}))*\]/g)) {
      const nums = (m[0].match(/\d+/g) || []).map(Number);
      if (nSources > 0 && nums.some((x) => x > nSources)) high('ΠΑΡΑΠΟΜΠΗ', m[0], `Η παραπομπή ${m[0]} δείχνει πηγή που δεν υπάρχει (έχεις ${nSources} πηγές).`, 'Διόρθωσε τον αριθμό παραπομπής ώστε να αντιστοιχεί σε υπαρκτή πηγή ή αφαίρεσέ την.');
    }
    if (nSources > 0) {
      let c = 0; const seenSt = new Set();
      for (const m of t.matchAll(/(\d+[.,]?\d*\s?%|\b(?:19|20)\d{2}\b|\b\d+[.,]\d+\b)/g)) {
        const st = sentOf(t, m.index);
        if (st && !seenSt.has(st) && !/\[\d+/.test(st) && !/\[\[ΕΛΕΓΧΟΣ/.test(st) && !/^\s*[|-]/.test(st) && c < 2) { c++; seenSt.add(st); add(i, 'ΑΝΥΠΟΣΤΑΤΟ', st.slice(0, 140), `Αριθμητικό στοιχείο («${m[0]}») χωρίς παραπομπή.`, 'Πρόσθεσε σωστή παραπομπή [n] από τις πηγές ή αφαίρεσε/γενίκευσε το στοιχείο.'); issues[issues.length - 1].severity = 'med'; }
      }
    }
    for (const st of String(t).split(/(?<=[.;!])\s+/)) { const w = wc(st); if (w > 45) { low('ΜΗΚΟΣ', st.slice(0, 120), `Πολύ μακριά πρόταση (${w} λέξεις), δυσκολεύει την ανάγνωση.`, 'Σπάσε την σε 2-3 μικρότερες προτάσεις χωρίς να αλλάξεις το νόημα.'); break; } }
    String(t).split(/\n\s*\n/).forEach((pt) => { const w = wc(pt); if (!/^\s*(\||[-•]|\d+\.)/.test(pt) && w > 170) low('ΜΗΚΟΣ', pt.slice(0, 120), `Πολύ μεγάλη παράγραφος (${w} λέξεις).`, 'Χώρισέ την σε δύο παραγράφους ανά υποθέμα.'); });
    if (lens[i] < 40 && !/συμπερασμ/.test(sec)) high('ΔΟΜΗ', '', `Η ενότητα έχει μόλις ${lens[i]} λέξεις.`, 'Ανάπτυξε την ενότητα με τα βασικά της σημεία.');
    else if (lens.length > 3 && lens[i] < avg * 0.4 && !/εισαγωγ|συμπερασμ/.test(sec)) low('ΔΟΜΗ', '', `Η ενότητα είναι πολύ μικρότερη από τις υπόλοιπες (${lens[i]} λέξεις, μέσος όρος ${Math.round(avg)}).`, 'Ανάπτυξέ την λίγο περισσότερο ώστε να ισορροπεί με τις άλλες.');
    const paraFirst = t.split(/\n\s*\n/)[0] || '';
    if (/^#{2,4}\s/.test(paraFirst) && t.split(/\n\s*\n/).length === 1) low('ΔΟΜΗ', paraFirst.slice(0, 80), 'Υπότιτλος χωρίς κείμενο από κάτω.', 'Πρόσθεσε κείμενο κάτω από τον υπότιτλο ή αφαίρεσέ τον.');
    for (const m of t.matchAll(/(^|[\s(«])([\p{L}]{4,})\s+([\p{L}]{4,})\s+\2\s+\3(?![\p{L}])/giu)) { low('ΓΛΩΣΣΑ', m[0].trim(), 'Επανάληψη ίδιου ζεύγους λέξεων.', 'Διόρθωσε τη διατύπωση.'); break; }
    const o = (t.match(/\(/g) || []).length, c2 = (t.match(/\)/g) || []).length; if (o !== c2) low('ΓΛΩΣΣΑ', '', 'Ασύμμετρες παρενθέσεις.', 'Κλείσε ή αφαίρεσε την παρένθεση που λείπει.');
    if (((t.match(/«/g) || []).length) !== ((t.match(/»/g) || []).length)) low('ΓΛΩΣΣΑ', '', 'Ασύμμετρα εισαγωγικά « ».', 'Κλείσε ή αφαίρεσε τα εισαγωγικά που λείπουν.');
  });
  if (lim.maxWords && total > lim.maxWords) { const big = lens.indexOf(Math.max(...lens)); add(big, 'ΜΗΚΟΣ', '', `Το κείμενο έχει ${total} λέξεις, πάνω από το όριο των ${lim.maxWords}.`, `Μείωσε περίπου ${total - lim.maxWords} λέξεις (σύντμηση, αφαίρεση περιττών ή επαναλαμβανόμενων σημείων) χωρίς να χαθούν βασικά στοιχεία.`); issues[issues.length - 1].severity = 'high'; }
  if (lim.minWords && total < lim.minWords) { const sm = lens.indexOf(Math.min(...lens)); add(sm, 'ΜΗΚΟΣ', '', `Το κείμενο έχει ${total} λέξεις, λιγότερες από το ελάχιστο των ${lim.minWords}.`, `Πρόσθεσε περίπου ${lim.minWords - total} λέξεις ουσιαστικού περιεχομένου από τις σημειώσεις έρευνας.`); issues[issues.length - 1].severity = 'high'; }
  issues.push(...require('./repeats').repeatChecks(sections, opts || {}));
  issues.push(...require('./hygiene').hygieneChecks(sections, opts || {}));
  issues.push(...require('./rules').ruleChecks(sections, nSources));
  // στοιχεία που θέλουν έλεγχο
  sections.forEach((s, i) => { const n = (String(s.text).match(/\[\[ΕΛΕΓΧΟΣ/g) || []).length; if (n) add(i, 'ΕΛΕΓΧΟΣ', '', `${n} σημείο(α) περιμένουν δική σου επαλήθευση.`, 'Επαλήθευσέ τα σε πηγή ή αφαίρεσέ τα.'); });
  return issues;
}

module.exports = { localChecks, cleanText };
