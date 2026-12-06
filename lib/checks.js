// Τοπικοί (δωρεάν) έλεγχοι ποιότητας κειμένου
const ABS = ['χωρίς παρενέργειες', 'απόλυτα ασφαλ', 'εγγυάται', 'αδιαπραγμάτευτ', 'εξαιρετικά', 'κορυφαία προτεραιότητα', '100%', 'πάντοτε', 'ποτέ δεν', 'απολύτως', 'αναμφίβολα', 'αναντικατάστατ'];
const CLICHE = ['στη σημερινή εποχή', 'στις μέρες μας', 'αξίζει να σημειωθεί', 'συμπερασματικά', 'αποτελεί ένα εξαιρετικά', 'ουσιαστικά', 'αποτελεί απαραίτητο εφόδιο', 'στην παρούσα εργασία παρουσιάζουμε', 'παίζει καθοριστικό ρόλο', 'καθημερινή κλινική πράξη'];
const FAKE_HINT = /(νοσοκομεί|Πανεπιστήμι|ΚΑΤ\b|Ευαγγελισμ|ΙΚΑ|ΕΟΠΥΥ|Cochrane|WHO|ΠΟΥ\b)/;

const words = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 3);
const sentences = (t) => String(t).split(/(?<=[.!;·])\s+/).map((x) => x.trim()).filter((x) => x.length > 40);

function localChecks(sections, nSources) {
  const issues = [];
  const add = (i, category, quote, problem, fix) => issues.push({ sectionIndex: i, category, quote, problem, fix, source: 'local' });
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
  // στοιχεία που θέλουν έλεγχο
  sections.forEach((s, i) => { const n = (String(s.text).match(/\[\[ΕΛΕΓΧΟΣ/g) || []).length; if (n) add(i, 'ΕΛΕΓΧΟΣ', '', `${n} σημείο(α) περιμένουν δική σου επαλήθευση.`, 'Επαλήθευσέ τα σε πηγή ή αφαίρεσέ τα.'); });
  return issues;
}

module.exports = { localChecks };
