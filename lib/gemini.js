// Επικοινωνία με το Gemini (δωρεάν κλειδί από Google AI Studio)
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const budget = require('./budget');

async function resolveUri(u) {
  try {
    const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(6000) });
    return r.headers.get('location') || u;
  } catch { return u; }
}

let modelCache = null;
const FALLBACK = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
// Ρωτάει το Gemini ποια μοντέλα είναι διαθέσιμα και διαλέγει τα πιο πρόσφατα Flash
async function availableModels(key) {
  if (modelCache && modelCache.key === key) return modelCache.list;
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000) });
    if (res.status === 400 || res.status === 403) throw new Error('Το κλειδί Gemini δεν είναι σωστό. Έλεγξέ το στις Ρυθμίσεις.');
    if (!res.ok) return { smart: FALLBACK, fast: [...FALLBACK].reverse() };
    const data = await res.json();
    const rows = (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace('models/', ''))
      .map((n) => { const x = /^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/.exec(n); return x ? { n, v: parseFloat(x[1]), lite: !!x[2] } : null; })
      .filter(Boolean)
      .sort((a, b) => (b.v - a.v) || (a.lite - b.lite));
    const list = rows.length ? { smart: rows.map((r) => r.n), fast: [...rows].sort((a, b) => (b.lite - a.lite) || (b.v - a.v)).map((r) => r.n) } : { smart: FALLBACK, fast: [...FALLBACK].reverse() };
    modelCache = { key, list };
    return list;
  } catch (e) {
    if (/κλειδί/.test(e.message)) throw e;
    return { smart: FALLBACK, fast: [...FALLBACK].reverse() };
  }
}

async function gemini({ key, model, system, prompt, search = false, json = false, temperature = 0.7, tier = 'smart', onWait }) {
  if (!key) throw new Error('Δεν έχει μπει κλειδί Gemini. Πήγαινε στις Ρυθμίσεις.');
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature }
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  if (search) body.tools = [{ google_search: {} }];
  if (json) body.generationConfig.responseMimeType = 'application/json';

  const auto = !model || model === 'auto' || /^gemini-2\.5/.test(model);
  const listed = await availableModels(key);
  const base = [...new Set([...(auto ? [] : [model]), ...listed[tier] || listed.smart])].slice(0, 5);
  const models = [...base.filter((m) => !budget.isCool(m)), ...base.filter((m) => budget.isCool(m))]; // πρώτα όσα δεν είναι «κουρασμένα»
  let lastErr;
  let useSearch = search;
  for (let round = 0; round < 4; round++) {
    let all404 = true;
    for (const m of models) {
      const b = { ...body };
      if (!useSearch) delete b.tools;
      let res;
      await budget.acquire();
      try {
        if (onWait && round + models.length > 1) onWait(`Χρησιμοποιώ το μοντέλο ${m}…`);
        res = await fetch(`${BASE}${m}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify(b),
          signal: AbortSignal.timeout(120000)
        });
      } catch (e) {
        all404 = false;
        lastErr = new Error('Δεν απάντησε το Gemini (ίντερνετ ή αργή σύνδεση).');
        continue;
      } finally { budget.release(); }
      if (res.ok) {
        budget.ok();
        const data = await res.json();
        const cand = data.candidates && data.candidates[0];
        const text = cand && cand.content && cand.content.parts
          ? cand.content.parts.map((p) => p.text || '').join('') : '';
        if (!text) { all404 = false; lastErr = new Error('Το Gemini δεν επέστρεψε κείμενο. Δοκίμασε ξανά.'); continue; }
        const chunks = (cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || [];
        let sources = chunks.filter((c) => c.web).map((c) => ({ title: c.web.title || '', uri: c.web.uri }));
        const seen = new Set();
        sources = sources.filter((s) => (seen.has(s.uri) ? false : seen.add(s.uri)));
        return { text, sources, model: m, searched: useSearch };
      }
      const errText = await res.text().catch(() => '');
      if (res.status === 400 && /API key/i.test(errText)) throw new Error('Το κλειδί Gemini δεν είναι σωστό. Έλεγξέ το στις Ρυθμίσεις.');
      if (res.status === 403) throw new Error('Το κλειδί Gemini δεν έχει δικαίωμα. Φτιάξε νέο στο aistudio.google.com.');
      if (res.status === 404) { lastErr = new Error('Το μοντέλο ' + m + ' δεν βρέθηκε.'); continue; }
      all404 = false;
      if ([429, 500, 503].includes(res.status)) {
        const hint = budget.retryHint(errText); budget.hit(hint); budget.coolModel(m, Math.max(hint, 20000));
        lastErr = new Error('Το Gemini είναι απασχολημένο ή έφτασε το όριο χρήσης (' + res.status + ').');
        continue; // δοκίμασε αμέσως το επόμενο μοντέλο
      }
      lastErr = new Error(`Σφάλμα Gemini ${res.status}: ${errText.slice(0, 200)}`);
      if (res.status === 400 && useSearch) { useSearch = false; if (onWait) onWait('Η αναζήτηση στο ίντερνετ δεν επιτρέπεται· συνεχίζω χωρίς.'); }
    }
    if (all404) break;
    if (round === 1 && useSearch) { useSearch = false; if (onWait) onWait('Η αναζήτηση στο ίντερνετ είναι απασχολημένη· συνεχίζω χωρίς αυτήν.'); continue; }
    const wait = 8000 + round * 8000;
    if (onWait) onWait(`Όλα τα μοντέλα είναι απασχολημένα· ξαναπροσπαθώ σε ${Math.round(wait / 1000)}″…`);
    await sleep(wait);
  }
  throw lastErr || new Error('Άγνωστο σφάλμα Gemini.');
}

function parseJson(text) {
  const t = text.trim().replace(/^```json\s*/i, '').replace(/```$/, '');
  try { return JSON.parse(t); } catch {
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    const c = t.indexOf('['), d = t.lastIndexOf(']');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    if (c >= 0 && d > c) return JSON.parse(t.slice(c, d + 1));
    throw new Error('Μη έγκυρη απάντηση από το Gemini. Δοκίμασε ξανά.');
  }
}

const DEFAULT_STYLE =
  'Απλή, καθαρή νεοελληνική γλώσσα για μαθητή ΣΑΕΚ. Πρώτο πληθυντικό ή απρόσωπο ύφος, ' +
  'μέτριες προτάσεις (12-22 λέξεις), πρακτικά παραδείγματα, χωρίς φλύαρες εκφράσεις.';

const { RULES_TEXT } = require('./rules');
function systemPrompt(settings) {
  const style = settings.styleCard || DEFAULT_STYLE;
  return (
    'Είσαι βοηθός που γράφει εργασίες σε ελληνικά (μονοτονικό σύστημα) για σπουδαστή ΣΑΕΚ (μεταλυκειακό επίπεδο). ' +
    'Ύφος: ' + style + ' ' +
    'ΚΑΝΟΝΕΣ ΑΞΙΟΠΙΣΤΙΑΣ: (1) Μην επινοείς στοιχεία. Ονόματα νοσοκομείων, ιδρυμάτων, ερευνητών, χρονολογίες, αριθμούς, ποσοστά, νόμους και κανονισμούς γράφεις ΜΟΝΟ αν υπάρχουν στις σημειώσεις ή στις πηγές· αλλιώς γενίκευσε ή παράλειψέ τα. ' +
    '(2) Αν κάτι είναι αβέβαιο, σημείωσέ το με [[ΕΛΕΓΧΟΣ: τι να επαληθευτεί]]· χρησιμοποίησέ το με φειδώ, όχι για πράγματα που ξέρεις με βεβαιότητα. ' +
    '(3) Απόφυγε απόλυτους ισχυρισμούς («χωρίς παρενέργειες», «απόλυτα ασφαλές», «εγγυάται», «εξαιρετικά», «αδιαπραγμάτευτο»)· γράψε μετρημένα και ακριβή. ' +
    '(4) Μην αντιφάσκεις με άλλες ενότητες και μην επαναλαμβάνεις την ίδια πληροφορία σε περισσότερες ενότητες. ' +
    'ΚΑΝΟΝΕΣ ΥΦΟΥΣ: ποίκιλλε το μήκος προτάσεων και παραγράφων (μερικές σύντομες προτάσεις, άλλες μακρύτερες)· μην ξεκινάς διαδοχικές προτάσεις με «Παράλληλα», «Επιπλέον», «Αντίθετα», «Με αυτόν τον τρόπο»· ' +
    'απόφυγε κλισέ («στη σημερινή εποχή», «αξίζει να σημειωθεί», «καθημερινή κλινική πράξη»)· προτίμησε συγκεκριμένες, πρακτικές διατυπώσεις. ' +
    RULES_TEXT + ' ' +
    'Μην χρησιμοποιείς markdown (**, #). Παράγραφοι χωρισμένες με κενή γραμμή. Ορθογραφία και τόνοι άψογοι.'
  );
}

module.exports = { gemini, parseJson, resolveUri, systemPrompt, DEFAULT_STYLE };
