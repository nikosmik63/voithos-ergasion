// Έξυπνη κατανομή πόρων για τις κλήσεις στο Gemini.
// 1) Ρυθμιστής ταυτόχρονων αιτημάτων (AIMD): ξεκινά με 4, ανεβαίνει όσο όλα πάνε καλά και
//    μειώνεται στο μισό μόλις το Gemini πει «περίμενε» (429/503), με παύση όσο ζητά ο ίδιος.
// 2) Ψύξη μοντέλων: ένα μοντέλο που μόλις απάντησε «απασχολημένο» δεν ξαναδοκιμάζεται αμέσως.
// 3) Δρομολόγηση: μηχανικές διορθώσεις στο γρήγορο μοντέλο, ουσιαστικές (πηγές, γεγονότα) στο ισχυρό.
const gov = { limit: 4, min: 1, max: 8, active: 0, q: [], okStreak: 0, pauseUntil: 0, hits: 0, timer: null };

function pump() {
  clearTimeout(gov.timer); gov.timer = null;
  while (gov.q.length && gov.active < gov.limit && Date.now() >= gov.pauseUntil) { gov.active++; gov.q.shift()(); }
  if (gov.q.length && gov.active < gov.limit) gov.timer = setTimeout(pump, Math.max(50, gov.pauseUntil - Date.now()));
}
function acquire() { return new Promise((res) => { gov.q.push(res); pump(); }); }
function release() { gov.active = Math.max(0, gov.active - 1); pump(); }
function ok() { gov.okStreak++; if (gov.okStreak >= 5 && gov.limit < gov.max) { gov.limit++; gov.okStreak = 0; pump(); } }
function hit(retryMs) {
  gov.hits++; gov.okStreak = 0; gov.limit = Math.max(gov.min, Math.floor(gov.limit / 2));
  gov.pauseUntil = Math.max(gov.pauseUntil, Date.now() + Math.min(60000, retryMs || 3000));
}
const stats = () => ({ limit: gov.limit, active: gov.active, queued: gov.q.length, hits: gov.hits });
function reset(o = {}) { Object.assign(gov, { limit: 4, min: 1, max: 8, active: 0, q: [], okStreak: 0, pauseUntil: 0, hits: 0 }, o); }

const cool = new Map();
const coolModel = (m, ms) => cool.set(m, Date.now() + (ms || 20000));
const isCool = (m) => (cool.get(m) || 0) > Date.now();
const retryHint = (txt) => { const m = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(String(txt || '')); return m ? Math.ceil(parseFloat(m[1]) * 1000) : 0; };

// Κατηγορίες που χρειάζονται κρίση ή γνώση του περιεχομένου· οι υπόλοιπες είναι μηχανικές
const CONTENT = /^(ΑΝΥΠΟΣΤΑΤΟ|ΠΑΡΑΠΟΜΠΗ|ΑΝΤΙΦΑΣΗ|ΑΣΥΝΕΠΕΙΑ|ΕΛΕΓΧΟΣ|ΓΕΜΙΣΜΑ|ΔΟΜΗ|ΚΑΛΥΨΗ|ΕΛΛΕΙΨΗ|ΥΠΕΡΒΟΛΗ)/;
const needsSmart = (fixes) => (fixes || []).some((f) => CONTENT.test(String(f.category || '')) || f.severity === 'high' && !/^(ΥΠΟΛΕΙΜΜΑ AI|ΚΟΜΜΕΝΟ ΚΕΙΜΕΝΟ|ΓΛΩΣΣΑ)/.test(String(f.category || '')));
const tierFor = (fixes) => (needsSmart(fixes) ? 'smart' : 'fast');
const W = { high: 5, med: 2, low: 1 };
const score = (fixes) => (fixes || []).reduce((a, f) => a + (W[f.severity] || 2), 0);

module.exports = { acquire, release, ok, hit, stats, reset, coolModel, isCool, retryHint, tierFor, needsSmart, score };
