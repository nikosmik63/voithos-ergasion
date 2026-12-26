// Έλεγχος επαναλήψεων: φράσεις που ξαναγυρνούν, προτάσεις που ξεκινούν συνέχεια με την ίδια λέξη,
// παρόμοιες προτάσεις μέσα στην ίδια ενότητα και παράγραφοι που λένε σχεδόν το ίδιο με άλλα λόγια.
// Επίπεδα: loose (χαλαρός), normal (κανονικός), strict (αυστηρός).
const LEVELS = {
  loose:  { phrase: 4, opener: 4, sent: 0.65, para: 0.75 },
  normal: { phrase: 3, opener: 3, sent: 0.5,  para: 0.6 },
  strict: { phrase: 2, opener: 3, sent: 0.4,  para: 0.5 }
};
const STOPW = new Set(('ο η το οι τα των του της την τον τη στο στη στην στον στα στις στους και κι να με για απο απ σε που ως ειναι ηταν θα εχει εχουν μπορει μια ενα ενας δεν ειναι αυτο αυτη αυτα αυτες αυτοι οπως οταν ωστε αλλα ή ή επισης οχι πιο μεσω καθως μεταξυ κατα προς χωρις μετα πριν εαν αν the and of to in a is').split(' '));
const norm = (w) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ');

// Αφαιρεί ό,τι δεν είναι κανονικό κείμενο: παραπομπές, σημάνσεις, πίνακες, υπότιτλοι
function clean(t) {
  return String(t || '').split('\n').filter((l) => !/^\s*(\||#)/.test(l)).join('\n')
    .replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, ' ').replace(/\[\d+(?:\s*[,;–-]\s*\d+)*\]/g, ' ').replace(/[*_]/g, '');
}
function tokens(text) {
  const out = []; const re = /[\p{L}\p{N}]+/gu; let m;
  while ((m = re.exec(text))) out.push({ w: norm(m[0]), s: m.index, e: m.index + m[0].length });
  return out;
}
const isContent = (w) => w.length >= 4 && !STOPW.has(w) && !/^\d+$/.test(w);

// Απόσπασμα γύρω από μια φράση, από αρχή λέξης μέχρι τέλος λέξης, έως περίπου 15 λέξεις
function snap(t, a, b) {
  let s = Math.max(0, a - 25), e = Math.min(t.length, b + 25);
  while (s > 0 && /\S/.test(t[s - 1])) s--; while (e < t.length && /\S/.test(t[e])) e++;
  return t.slice(s, e).replace(/\s+/g, ' ').trim().split(' ').slice(0, 15).join(' ');
}

function repeatChecks(sections, opts = {}) {
  const L = LEVELS[opts.level] || LEVELS.normal;
  const topic = new Set(tokens(opts.title || '').map((t) => t.w).filter(isContent));
  const issues = [];
  const add = (i, quote, problem, fix, severity = 'low') => issues.push({ sectionIndex: i, category: 'ΕΠΑΝΑΛΗΨΗ', quote, problem, fix, severity, source: 'local' });
  const secs = sections.map((s) => { const text = clean(s.text); return { text, tok: tokens(text) }; });

  // 1) Φράσεις που επαναλαμβάνονται σε όλη την εργασία (ακολουθίες 4 λέξεων με τουλάχιστον 2 ουσιαστικές)
  const N = 4; const grams = new Map();
  secs.forEach((sc, i) => sc.tok.forEach((_, k) => {
    if (k + N > sc.tok.length) return;
    const win = sc.tok.slice(k, k + N); const key = win.map((x) => x.w).join(' ');
    const content = win.filter((x) => isContent(x.w) && !topic.has(x.w)).length;
    if (content < 2) return;
    if (!grams.has(key)) grams.set(key, []);
    grams.get(key).push({ i, k });
  }));
  const hits = [...grams.entries()].filter(([, v]) => v.length >= L.phrase).sort((a, b) => b[1].length - a[1].length);
  const used = new Set(); let phrases = 0;
  for (const [key, occ] of hits) {
    if (phrases >= 6) break;
    if (occ.every((o) => used.has(o.i + ':' + o.k))) continue; // καλύπτεται ήδη από μεγαλύτερη φράση
    // επέκταση προς τα δεξιά όσο όλες οι εμφανίσεις συμφωνούν
    let len = N;
    for (;;) { const nx = occ.map((o) => (secs[o.i].tok[o.k + len] || {}).w); if (nx[0] && nx.every((x) => x === nx[0])) len++; else break; }
    occ.forEach((o) => { for (let d = 0; d < len; d++) used.add(o.i + ':' + (o.k + d)); });
    phrases++;
    const first = occ[0];
    occ.slice(1).forEach((o) => {
      const sc = secs[o.i]; const a = sc.tok[o.k].s; const b = sc.tok[Math.min(o.k + len, sc.tok.length) - 1].e;
      const shown = sc.text.slice(a, b);
      add(o.i, snap(sc.text, a, b),
        `Η φράση «${shown}» εμφανίζεται ${occ.length} φορές στην εργασία (πρώτα στην ενότητα ${first.i + 1}).`,
        'Πες το με διαφορετικά λόγια ή αφαίρεσε τη φράση αν δεν προσθέτει κάτι. Μην αλλάξεις παραπομπές ή αριθμούς.');
    });
  }

  // 2) Προτάσεις που ξεκινούν συνέχεια με τα ίδια λόγια, ανά ενότητα
  secs.forEach((sc, i) => {
    const sents = sc.text.split(/(?<=[.;!])\s+/).map((x) => x.trim()).filter((x) => tokens(x).length >= 5);
    const byOp = new Map();
    sents.forEach((x, k) => { const t = tokens(x).slice(0, 1).map((y) => y.w); const key = t.join(' '); if (!byOp.has(key)) byOp.set(key, []); byOp.get(key).push(k); });
    byOp.forEach((ks, key) => {
      if (ks.length < L.opener || key.length < 4 || key.split(' ').every((w) => STOPW.has(w))) return;
      ks.slice(L.opener - 1).forEach((k) => add(i, sents[k].split(/\s+/).slice(0, 9).join(' '),
        `${ks.length} προτάσεις της ενότητας ξεκινούν με την ίδια λέξη («${sents[ks[0]].split(/\s+/)[0].replace(/[,.;:]+$/, '')}»).`,
        'Ξεκίνα αυτή την πρόταση διαφορετικά (άλλη σύνδεση ή άλλη σειρά λέξεων) χωρίς να αλλάξει το νόημα.'));
    });
  });

  // 3) Παρόμοιες προτάσεις μέσα στην ίδια ενότητα (οι διαφορετικές ενότητες καλύπτονται από τον βασικό έλεγχο)
  secs.forEach((sc, i) => {
    const sents = sc.text.split(/(?<=[.;!])\s+/).map((x) => x.trim()).map((x) => ({ x, w: new Set(tokens(x).map((t) => t.w).filter(isContent)) })).filter((s) => s.w.size >= 6);
    for (let a = 0; a < sents.length; a++) for (let b = a + 1; b < sents.length; b++) {
      let inter = 0; sents[a].w.forEach((w) => { if (sents[b].w.has(w)) inter++; });
      const j = inter / (sents[a].w.size + sents[b].w.size - inter);
      if (j >= L.sent) { add(i, sents[b].x.slice(0, 110), 'Η πρόταση λέει σχεδόν το ίδιο με προηγούμενη πρόταση της ίδιας ενότητας.', 'Αφαίρεσε την ή ένωσέ τες σε μία πρόταση χωρίς να χαθεί καμία πληροφορία.', 'med'); break; }
    }
  });

  // 4) Παράγραφοι με το ίδιο νόημα και διαφορετική διατύπωση (κοινές ουσιαστικές λέξεις, με ρίζες 5 γραμμάτων)
  const paras = [];
  secs.forEach((sc, i) => sc.text.split(/\n\s*\n/).forEach((p, k) => { const st = new Set(tokens(p).map((t) => t.w).filter((w) => isContent(w) && !topic.has(w)).map((w) => w.slice(0, 5))); if (st.size >= 14) paras.push({ i, k, p, st }); }));
  const flagged = new Set();
  for (let a = 0; a < paras.length; a++) for (let b = a + 1; b < paras.length; b++) {
    const A = paras[a], B = paras[b]; const key = B.i + ':' + B.k; if (flagged.has(key)) continue;
    let inter = 0; A.st.forEach((w) => { if (B.st.has(w)) inter++; });
    if (inter / Math.min(A.st.size, B.st.size) >= L.para) {
      flagged.add(key);
      add(B.i, B.p.replace(/\s+/g, ' ').trim().slice(0, 110), `Η παράγραφος λέει σχεδόν τα ίδια με παράγραφο της ενότητας ${A.i + 1}.`,
        'Αν δεν προσθέτει κάτι καινούργιο, γράψε μόνο τη λέξη ΔΙΑΓΡΑΦΗ· αλλιώς κράτα μόνο τη νέα πληροφορία και αφαίρεσε ό,τι ειπώθηκε ήδη.', 'med');
    }
  }
  return issues;
}

module.exports = { repeatChecks, LEVELS };
