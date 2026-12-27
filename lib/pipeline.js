const { gemini, parseJson, resolveUri, systemPrompt } = require('./gemini');
const scholar = require('./scholar');
const { sanitizeSection } = require('./common');
const budget = require('./budget');
const { extractQuestions, cleanHeading, localPages } = require('./questions');
const { normalize, parseLocal, describe, summary, wordsPerPage } = require('./format');

// Λέξεις του κειμένου της εργασίας (χωρίς σημάνσεις ελέγχου, παραπομπές και σύμβολα μορφοποίησης)
function countWords(sections) {
  return (sections || []).reduce((n, s) => n + ((String(s.text || '').replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, ' ').replace(/\s?\[\d+(?:\s*[,;–-]\s*\d+)*\]/g, ' ').replace(/[*#|]/g, ' ').match(/[\p{L}\p{N}]+/gu) || []).length), 0);
}

const ctx = (s) => ({ key: s.apiKey, model: s.model });
const NOTES_CAP = 40000;
function courseBlock(job) {
  const used = (job.courseNotes || []).filter((n) => n.use && n.text);
  if (!used.length) return '';
  let text = used.map((n) => `--- ${n.name} ---\n${n.text}`).join('\n\n');
  if (text.length > NOTES_CAP) text = text.slice(0, NOTES_CAP) + '\n[…περικομμένο]';
  return '\nΣΗΜΕΙΩΣΕΙΣ ΜΑΘΗΜΑΤΟΣ (κύρια βάση της εργασίας· ακολούθησε την ορολογία και την προσέγγιση που διδάχθηκε ο σπουδαστής, και χρησιμοποίησε τις πηγές του διαδικτύου μόνο για συμπλήρωση ή επαλήθευση):\n' + text + '\n';
}

function fieldLine(job) {
  return `ΠΕΔΙΟ: ${job.profile.specialty || '-'} / ${job.profile.course || '-'} (εκπαίδευση ΣΑΕΚ). Τα κείμενα πρέπει να αφορούν ΑΥΤΟ το πεδίο· αν ο όρος του θέματος έχει και άλλη σημασία σε άλλο τομέα (π.χ. «κινησιολογία/kinesiology» για τον άνθρωπο και όχι κινηματική μηχανημάτων/ρομποτική/μηχανική), αγνόησε τις άλλες σημασίες.`;
}

async function scholarQueries(settings, job, onWait) {
  const prompt =
    `Θέμα εργασίας: «${job.topic}». Μάθημα: ${job.profile.course || '-'} | Ειδικότητα: ${job.profile.specialty || '-'}.\n` + fieldLine(job) + '\n' +
    'Φτιάξε όρους αναζήτησης για ακαδημαϊκές βάσεις (PubMed, OpenAlex). Κάθε όρος να περιέχει και λέξη που καθορίζει το πεδίο (π.χ. "human", "patients", "physiotherapy", "occupational safety"), ώστε να μην βγουν άσχετοι τομείς. ' +
    'Απάντησε ΜΟΝΟ με JSON: {"queries": ["3 αγγλικοί όροι, από γενικός σε ειδικός"], "greek": "1 ελληνικός όρος", "field": "το επιστημονικό πεδίο σε 3-6 αγγλικές λέξεις"}.';
  try {
    const r = await gemini({ ...ctx(settings), prompt, json: true, temperature: 0.2, tier: 'fast', onWait });
    const j = parseJson(r.text);
    return { queries: [...(j.queries || []).slice(0, 3), j.greek].filter(Boolean), field: j.field || '' };
  } catch { return { queries: [job.topic], field: '' }; }
}

// Αφαιρεί αποτελέσματα που ανήκουν σε άλλο επιστημονικό πεδίο
async function filterRelevant(settings, job, sources, field, onWait) {
  if (!sources.length) return sources;
  const list = sources.map((s, i) => `${i}. ${s.title}${s.kind === 'scholar' ? ' — ' + (s.journal || '') + '. ' + (s.abstract || '').slice(0, 220) : ' (' + s.uri + ')'}`).join('\n');
  const prompt = `Θέμα εργασίας: «${job.topic}». ${fieldLine(job)} ${field ? 'Πεδίο: ' + field + '.' : ''}\n\nΒαθμολόγησε κάθε πηγή 0-3 ως προς το αν αφορά ΑΚΡΙΒΩΣ το θέμα στο σωστό πεδίο (0 = άλλο πεδίο ή άσχετο, 1 = μακρινό, 2 = σχετικό, 3 = πολύ σχετικό).\n${list}\n\nΑπάντησε ΜΟΝΟ με JSON: {"scores": [{"i": 0, "s": 3}, ...]}`;
  try {
    const r = await gemini({ ...ctx(settings), prompt, json: true, temperature: 0, tier: 'fast', onWait });
    const sc = {}; (parseJson(r.text).scores || []).forEach((x) => { sc[x.i] = x.s; });
    if (!Object.keys(sc).length) return sources;
    return sources.map((s, i) => {
      const v = sc[i]; if (v === undefined) return s;
      s.relevance = v;
      if (v < 2) { s.use = false; s.offTopic = true; }
      return s;
    }).filter((s) => !(s.kind === 'scholar' && s.offTopic));
  } catch { return sources; }
}

async function research(settings, job, onWait) {
  const prompt =
    `Θέμα εργασίας: ${job.topic}\n` +
    `Μάθημα: ${job.profile.course || '-'} | Ειδικότητα: ${job.profile.specialty || '-'}\n` +
    `Οδηγίες εκπαιδευτή: ${job.instructions || '-'}\n` +
    (job.extra ? `Επιπλέον κατεύθυνση: ${job.extra}\n` : '') + courseBlock(job) +
    fieldLine(job) + '\nΚάνε αναζήτηση στο διαδίκτυο και γράψε σημειώσεις έρευνας στα ελληνικά με τις εξής ενότητες:\n' +
    '1) Βασικές έννοιες και ορισμοί\n2) Πρακτικά στοιχεία, διαδικασίες, κανονισμοί (ακριβή στοιχεία ΜΟΝΟ αν τα βρήκες σε πηγή)\n' +
    '3) Παραδείγματα και εφαρμογές, κατά προτίμηση στην Ελλάδα\n' +
    '4) Σημεία όπου οι πηγές διαφωνούν ή τα στοιχεία είναι αβέβαια (σύγκριση πηγών)\n' +
    'Προτίμησε επιστημονικά περιοδικά, επίσημους φορείς, πανεπιστήμια και εγχειρίδια· απόφυγε blogs, φόρουμ και εμπορικές σελίδες. Μην επινοείς στοιχεία. ' +
    'Μορφή: επικεφαλίδες και κουκκίδες με «-», χωρίς markdown.';
  // παράλληλα: ιστός (Gemini + Google Search) και επιστημονικές βάσεις
  if (onWait) onWait('Αναζήτηση στο ίντερνετ και συγγραφή σημειώσεων έρευνας…');
  const webP = gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, search: true, temperature: 0.3, onWait });
  let scholarErr = ''; let fieldName = '';
  const schP = (async () => {
    if (onWait) onWait('Ορίζω όρους αναζήτησης για το σωστό επιστημονικό πεδίο…');
    const sq = await scholarQueries(settings, job, onWait); const qs = sq.queries; fieldName = sq.field;
    if (onWait) onWait(`Όροι αναζήτησης: ${qs.join(' · ').slice(0, 110)}`);
    const errs = [];
    const found = await scholar.searchScholar(qs, 8, (e) => errs.push(e), onWait);
    if (!found.length && errs.length) scholarErr = errs.join('; ');
    return found;
  })().catch((e) => { scholarErr = e.message; return []; });
  const [r, sch] = await Promise.all([webP, schP]);

  if (onWait) onWait(`Βρέθηκαν ${r.sources.length} ιστοσελίδες· αναγνωρίζω τους φορείς και ταξινομώ αξιοπιστία`);
  const web = [];
  for (const s of r.sources.slice(0, 14)) {
    const uri = await resolveUri(s.uri);
    const c = scholar.classifyWeb(uri);
    web.push({ kind: 'web', title: s.title, uri, use: c.use, rel: c.rel, relLabel: c.relLabel });
  }
  if (onWait) onWait(`Έλεγχος ότι ανοίγουν οι ${web.length} σύνδεσμοι`);
  await Promise.all(web.map(async (w) => { w.alive = await scholar.checkAlive(w.uri); if (w.alive === false) w.use = false; }));
  const order = { scholar: 0, high: 1, medium: 2, low: 3 };
  if (onWait) onWait(`Έλεγχος σχετικότητας ${sch.length + web.length} πηγών ως προς το θέμα και το πεδίο`);
  const checked = await filterRelevant(settings, job, [...sch, ...web], fieldName, onWait);
  const sources = checked.sort((a, b) => order[a.rel] - order[b.rel]);
  if (onWait) onWait(`Έτοιμες ${sources.filter((s) => s.kind === 'scholar').length} επιστημονικές πηγές και ${sources.filter((s) => s.kind !== 'scholar').length} ιστοσελίδες (αφαιρέθηκαν ${sch.length + web.length - sources.length} άσχετες)`);
  return { notes: r.text, sources, searched: r.searched, model: r.model, scholarCount: sources.filter((s) => s.kind === 'scholar').length, scholarErr };
}

function srcLine(s, i, withAbs) {
  if (s.kind === 'scholar') return `[${i + 1}] ${s.citation}` + (withAbs && s.abstract ? `\n    Περίληψη: ${s.abstract.slice(0, 1100)}` : '');
  return `[${i + 1}] ${s.title} ${s.uri}`;
}

async function outline(settings, job, onWait) {
  const Q = extractQuestions(job.instructions);
  const n = Q.length ? Q.length : Math.min(10, Math.max(4, Math.round(job.pages / 1.5)));
  const prompt =
    `Θέμα: ${job.topic}\nΈκταση: περίπου ${job.pages} σελίδες. ` + (Q.length ? `Ο εκπαιδευτής ζητά απαντήσεις σε ${Q.length} ερωτήσεις. Φτιάξε ΑΚΡΙΒΩΣ ${Q.length} ενότητες, μία για κάθε ερώτηση με τη σειρά τους, ΧΩΡΙΣ «Εισαγωγή» και ΧΩΡΙΣ «Συμπεράσματα». Ερωτήσεις:\n${Q.map((q, i) => (i + 1) + '. ' + q).join('\n')}\n` : `Ενότητες: ${n} (πρώτη «Εισαγωγή», τελευταία «Συμπεράσματα»).\n`) +
    `Οδηγίες εκπαιδευτή: ${job.instructions || '-'}\n` +
    (job.myNotes ? `Δική μου εμπειρία/στοιχεία που πρέπει να μπουν: ${job.myNotes}\n` : '') +
    courseBlock(job) + `\nΣημειώσεις έρευνας:\n${job.notes}\n\n` +
    'Φτιάξε περίγραμμα. Απάντησε ΜΟΝΟ με JSON: {"title": "τίτλος εργασίας", "sections": [{"heading": "...", "points": ["τι θα καλύψει, 2-4 σημεία"], "imageQuery": "συγκεκριμένος αγγλικός όρος αναζήτησης φωτογραφίας (π.χ. αντικείμενο ή διαδικασία) ή κενό", "imageQuery2": "ευρύτερος αγγλικός όρος ως εφεδρικός", "diagramIdea": "σύντομη περιγραφή απλού σχεδιαγράμματος που θα βοηθούσε (π.χ. διάγραμμα ροής, σύγκριση, κύκλος) ή κενό"}]}';
  if (onWait) onWait(`Σχεδιασμός περιγράμματος ${n} ενοτήτων από τις σημειώσεις και τις πηγές`);
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, json: true, temperature: 0.5, onWait });
  const j = parseJson(r.text);
  const mk = (s, h) => ({ heading: h || s.heading, points: s.points || [], imageQuery: s.imageQuery || '', imageQuery2: s.imageQuery2 || '', diagramIdea: s.diagramIdea || '' });
  const got = j.sections || [];
  // Όταν υπάρχουν ερωτήσεις, η δομή είναι ΔΙΚΗ ΜΑΣ: μία ενότητα ανά ερώτηση, με τον τίτλο της ερώτησης
  if (Q.length) return { title: j.title, sections: Q.map((q, i) => mk(got[i] || {}, cleanHeading(q))), qa: true };
  return { title: j.title, sections: got.map((s) => mk(s)) };
}

function weightOf(h) { return /εισαγωγ|συμπερασμ/i.test(h) ? 0.6 : 1; }

async function section(settings, job, idx, onWait) {
  const sec = job.sections[idx];
  const totalWords = Math.round(job.pages * wordsPerPage(job.format));
  const wsum = job.sections.reduce((n, s) => n + weightOf(s.heading), 0);
  const words = Math.round(totalWords * weightOf(sec.heading) / wsum);
  const used = job.sources.filter((s) => s.use);
  const srcList = used.map((s, i) => srcLine(s, i, true)).join('\n');
  const others = job.sections.map((s, i) => i === idx ? '' : `- ${s.heading}: ${s.points.join('; ')}`).filter(Boolean).join('\n');
  const isIntro = /εισαγωγ/i.test(sec.heading), isEnd = /συμπερασμ/i.test(sec.heading);
  const cite = used.length
    ? `Παραπομπές: χρησιμοποίησε ΜΟΝΟ τους αριθμούς 1 έως ${used.length} από τη λίστα πηγών (για τα επιστημονικά άρθρα στηρίξου αποκλειστικά σε όσα αναφέρει η περίληψή τους),  σε αγκύλες (π.χ. [2] ή [1, 3]), στο τέλος της πρότασης ή της παραγράφου που στηρίζεται στην πηγή· ΟΧΙ μετά από κάθε πρόταση. Μην επινοείς αριθμούς.`
    : 'ΔΕΝ υπάρχουν πηγές: μην βάλεις καμία παραπομπή σε αγκύλες.';
  const qa = extractQuestions(job.instructions).length > 0;
  const role = qa ? `Η ενότητα είναι η ΑΠΑΝΤΗΣΗ στην ερώτηση του εκπαιδευτή «${sec.heading}». Απάντησε απευθείας από την πρώτη πρόταση, με δικά σου λόγια, σύντομα και περιεκτικά, χωρίς εισαγωγή για την εργασία, χωρίς περίληψη και χωρίς να απαντάς σε άλλες ερωτήσεις.` : isEnd ? 'Είναι τα ΣΥΜΠΕΡΑΣΜΑΤΑ: σύνθεση των βασικών ιδεών με νέα διατύπωση. ΧΩΡΙΣ νέα στοιχεία, νέες παραπομπές ή αντιγραφή προτάσεων από άλλες ενότητες.' : isIntro ? 'Είναι η ΕΙΣΑΓΩΓΗ: μόνο πλαίσιο, σημασία του θέματος, στόχος και δομή της εργασίας. ΜΗΝ δίνεις αναλυτικά στοιχεία που ανήκουν στις επόμενες ενότητες.'
    : 'Κάλυψε αποκλειστικά τα σημεία αυτής της ενότητας.';
  const prompt =
    `Γράψε την ενότητα «${sec.heading}» της εργασίας «${job.title}».\n${role}\n` +
    `Σημεία που καλύπτει: ${sec.points.join('; ')}\n` +
    (sec.angle && ANGLES[sec.angle] ? `Τρόπος γραφής που ζήτησε ο χρήστης: ${ANGLES[sec.angle]}.\n` : '') +
    `Μήκος: περίπου ${words} λέξεις (μην το ξεπεράσεις πάνω από 15%).\n` +
    `Οι ΑΛΛΕΣ ενότητες καλύπτουν (μην τα επαναλάβεις εδώ):\n${others}\n` +
    `Οδηγίες εκπαιδευτή: ${job.instructions || '-'}\n` +
    (job.myNotes ? `Δική μου εμπειρία/στοιχεία (χρησιμοποίησέ τα όπου ταιριάζουν, πρώτο πρόσωπο επιτρέπεται εκεί): ${job.myNotes}\n` : '') +
    courseBlock(job) + `\nΣημειώσεις έρευνας:\n${job.notes}\n\nΠηγές:\n${srcList || '(καμία)'}\n\n` +
    cite + '\nΑν υπάρχει σύγκριση 3 ή περισσότερων στοιχείων με κοινά χαρακτηριστικά (π.χ. παράμετροι, πλεονεκτήματα), μπορείς να βάλεις ΕΝΑΝ πίνακα: κάθε γραμμή ξεκινά με | και τα κελιά χωρίζονται με |, χωρίς γραμμή «---», με την πρώτη γραμμή επικεφαλίδες. ' +
    'Μορφοποίηση: αν η ενότητα ξεπερνά τις 250 λέξεις, χώρισέ την με 2-3 υπότιτλους στη μορφή «## Υπότιτλος» (σε δική τους γραμμή). Βάλε σε **έντονα** μόνο τους 1-2 βασικούς όρους ανά παράγραφο. Για διαδικασία με σειρά βημάτων χρησιμοποίησε αριθμημένη λίστα «1. … 2. …», για απλή απαρίθμηση κουκκίδες «- ». Παράγραφοι 3-5 προτάσεων. ' +
    'Γράψε μόνο το κείμενο της ενότητας: χωρίς σχόλια προς τον χρήστη, χωρίς κενά πεδία ή [...], και χωρίς αγγλικές προτάσεις· τελείωσε την ενότητα με ολοκληρωμένη πρόταση.\n' +
    'Ποικιλία στη διατύπωση: μην ξεκινάς πολλές προτάσεις με την ίδια λέξη ή σύνδεση και μην επαναλαμβάνεις τις ίδιες φράσεις ή το ίδιο νόημα με άλλα λόγια.\n' +
    'Μην γράψεις τον τίτλο της ενότητας, μόνο το κείμενο.';
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, temperature: 0.7, onWait });
  return sanitizeSection(r.text, sec.heading);
}

async function review(settings, job, onWait) {
  const body = job.sections.map((s, i) => `#${i} ${s.heading}\n${s.text}`).join('\n\n');
  const prompt =
    `Είσαι αυστηρός αλλά δίκαιος διορθωτής εργασιών ΣΑΕΚ. Θέμα: «${job.title}». Οδηγίες εκπαιδευτή: ${job.instructions || '-'}. Αριθμός διαθέσιμων πηγών: ${(job.sources || []).filter((s) => s.use).length}.\n` +
    'Έλεγξε την εργασία και βρες τα ΣΗΜΑΝΤΙΚΑ προβλήματα (μέγιστο 14, πρώτα τα σοβαρότερα· μην επαναλαμβάνεις το ίδιο πρόβλημα). Έλεγξε ρητά και τους γενικούς κανόνες εργασίας που έχεις στο σύστημα. Κατηγορίες: ΑΝΥΠΟΣΤΑΤΟ (συγκεκριμένα ονόματα, αριθμοί ή ισχυρισμοί χωρίς πηγή ή που ίσως είναι επινοημένοι), ΑΝΤΙΦΑΣΗ (μεταξύ ενοτήτων ή μέσα στην ίδια), ΕΠΑΝΑΛΗΨΗ, ΕΠΙΣΤΗΜΟΝΙΚΟ ΛΑΘΟΣ (πραγματολογικό σφάλμα στο αντικείμενο), ΓΛΩΣΣΑ (ορθογραφία, τόνοι, δυσνόητες διατυπώσεις), ΕΛΛΕΙΨΗ (κάτι σημαντικό που ζητά το θέμα και λείπει), ΟΔΗΓΙΕΣ (συγκεκριμένη απαίτηση των οδηγιών του εκπαιδευτή που δεν καλύπτεται· δώσε sectionIndex της ενότητας που πρέπει να την καλύψει), ΣΥΝΑΦΕΙΑ (παράγραφος ή ενότητα που δεν σχετίζεται με το θέμα), ΥΦΟΣ (προσωπικό, καθομιλούμενο ή μη επίσημο ύφος), ΔΟΜΗ (παράγραφος χωρίς κεντρική ιδέα ή χωρίς σύνδεση με την προηγούμενη, εισαγωγή/συμπεράσματα που δεν κάνουν τη δουλειά τους), ΟΡΘΟΓΡΑΦΙΑ (λάθη ορθογραφίας, τόνων, στίξης), ΜΗΧΑΝΙΚΟ ΥΦΟΣ (κλισέ και στερεότυπες φράσεις, φουσκωμένες εκφράσεις, πολύ ομοιόμορφες προτάσεις ή παράγραφοι, γενικότητες χωρίς συγκεκριμένο παράδειγμα· πρότεινε πιο φυσική, απλή διατύπωση).\n' +
    'Για κάθε πρόβλημα δώσε JSON αντικείμενο: {"sectionIndex": αριθμός ενότητας, "category": "...", "quote": "ακριβές σύντομο απόσπασμα έως 15 λέξεις", "severity": "high ή med ή low (high = λάθος ή κίνδυνος βαθμού, low = βελτίωση)", "problem": "τι φταίει", "fix": "συγκεκριμένη οδηγία διόρθωσης"}.\n' +
    'Έλεγξε ρητά για ΕΠΑΝΑΛΗΨΕΙΣ: ίδιο νόημα που λέγεται ξανά με άλλα λόγια σε διαφορετικές παραγράφους ή ενότητες, πολλές προτάσεις με την ίδια αρχή, φράσεις-γέμισμα που ξαναγυρνούν. Κατηγορία ΕΠΑΝΑΛΗΨΗ, quote από το ΔΕΥΤΕΡΟ σημείο, και στο fix πες ποιο να αφαιρεθεί ή να συμπτυχθεί (ή γράψε ΔΙΑΓΡΑΦΗ αν η παράγραφος δεν προσθέτει τίποτα). Αυστηρότητα: ' + ({ loose: 'χαλαρή, μόνο ολοφάνερες επαναλήψεις', strict: 'αυστηρή, και μικρές επαναλήψεις' }[job.repeatLevel] || 'κανονική') + '.\n' +
    'Έλεγξε και: (α) ΑΝΤΙΦΑΣΕΙΣ ανάμεσα σε ενότητες (ίδιος αριθμός ή γεγονός με διαφορετική τιμή), (β) ασυνεπή ορολογία (ο ίδιος όρος με δύο ονομασίες) ή ασυνεπές πρόσωπο/ύφος, (γ) ΓΕΜΙΣΜΑ: φράσεις και αόριστοι ισχυρισμοί χωρίς συγκεκριμένο στοιχείο. Κατηγορίες ΑΣΥΝΕΠΕΙΑ και ΓΕΜΙΣΜΑ· στο fix πες ποια τιμή ή ποιος όρος να κρατηθεί, χωρίς να επινοήσεις στοιχεία.\n' +
    'Έλεγξε επίσης αν οι ισχυρισμοί με παραπομπή [n] στηρίζονται πράγματι στην περίληψη της πηγής n· αν όχι, κατηγορία ΑΝΥΠΟΣΤΑΤΟ.\n' +
    'Οι εικόνες και οι λεζάντες προστίθενται χωριστά από την εφαρμογή: ΜΗΝ αναφέρεις ως πρόβλημα την έλλειψη εικόνων ή λεζαντών μέσα στο κείμενο. ' + (extractQuestions(job.instructions).length ? 'Η εργασία είναι απαντήσεις σε ερωτήσεις του εκπαιδευτή, μία ενότητα ανά ερώτηση· ΜΗΝ ζητάς Εισαγωγή ή Συμπεράσματα και μην αναφέρεις ως πρόβλημα την απουσία τους. ' : '') + 'Απάντησε ΜΟΝΟ με JSON πίνακα. Αν δεν βρεις σημαντικά προβλήματα, απάντησε [].\n\nΠΗΓΕΣ:\n' + (job.sources || []).filter((s) => s.use).map((s, i) => srcLine(s, i, true)).join('\n').slice(0, 12000) + '\n\nΕΡΓΑΣΙΑ:\n' + body.slice(0, 60000);
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, json: true, temperature: 0.2, tier: job.alt ? 'fast' : 'smart', onWait });
  const arr = parseJson(r.text);
  return (Array.isArray(arr) ? arr : []).filter((x) => Number.isInteger(x.sectionIndex) && job.sections[x.sectionIndex])
    .map((x) => ({ sectionIndex: x.sectionIndex, category: String(x.category || 'ΑΛΛΟ').toUpperCase(), quote: x.quote || '', problem: x.problem || '', fix: x.fix || '', severity: ['high', 'med', 'low'].includes(x.severity) ? x.severity : 'med', source: 'ai' }));
}

// Βρίσκει την παράγραφο που περιέχει το απόσπασμα (ακριβής ή κατά προσέγγιση αντιστοίχιση)
const normT = (t) => String(t || '').toLowerCase().replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]|\[\d+(?:\s*[,;–-]\s*\d+)*\]|[*#|]/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
function locate(paras, quote) {
  const q = normT(quote); if (q.length < 8) return -1;
  const np = paras.map(normT);
  let i = np.findIndex((p) => p.includes(q)); if (i >= 0) return i;
  const qw = new Set(q.split(' ').filter((w) => w.length > 3)); if (qw.size < 3) return -1;
  let best = -1, bs = 0;
  np.forEach((p, k) => { const pw = new Set(p.split(' ')); let h = 0; qw.forEach((w) => { if (pw.has(w)) h++; }); const sc = h / qw.size; if (sc > bs) { bs = sc; best = k; } });
  return bs >= 0.6 ? best : -1;
}

// Στοχευμένη διόρθωση: ξαναγράφονται ΜΟΝΟ οι παράγραφοι που έχουν πρόβλημα. Ό,τι δεν εντοπίζεται σε παράγραφο (π.χ. «ΕΛΛΕΙΨΗ») διορθώνεται σε επίπεδο ενότητας.
async function fixSection(settings, job, idx, fixes, onWait) {
  const sec = job.sections[idx];
  const { cleanText } = require('./checks');
  let paras = String(sec.text || '').split(/\n\s*\n/).filter((x) => x.trim()).map((p) => cleanText(p).text);
  const byPara = {}; const wide = [];
  fixes.forEach((f) => { const k = f.quote ? locate(paras, f.quote) : -1; if (k >= 0) (byPara[k] = byPara[k] || []).push(f); else wide.push(f); });
  const keys = Object.keys(byPara).map(Number);
  const results = {};
  const work = keys.slice();
  const runOne = async () => {
    while (work.length) {
      const k = work.shift();
      const prompt =
        `Ενότητα «${sec.heading}» της εργασίας «${job.title}». Διόρθωσε ΜΟΝΟ την παρακάτω παράγραφο, εφαρμόζοντας ΜΟΝΟ αυτές τις διορθώσεις. Κράτα ίδια όλα τα υπόλοιπα (νόημα, ύφος, παραπομπές [n], μορφοποίηση, έντονα). ΜΗΝ προσθέσεις προτάσεις για εικόνες, λεζάντες ή για τη δομή της εργασίας. Μην προσθέσεις στοιχεία που δεν υπάρχουν στο κείμενο ή στις σημειώσεις έρευνας· μην βάλεις νέες παραπομπές εκτός αν η διόρθωση το ζητά ρητά. ` +
        `Αν η διόρθωση ζητά αφαίρεση ολόκληρης της παραγράφου, γράψε μόνο τη λέξη ΔΙΑΓΡΑΦΗ.\n\nΔιορθώσεις:\n` +
        byPara[k].map((f, i) => `${i + 1}. [${f.category}] «${f.quote}» — ${f.problem} → ${f.fix}`).join('\n') +
        `\n\nΠροηγούμενη παράγραφος (μόνο για συνοχή): ${(paras[k - 1] || '-').slice(0, 300)}\nΕπόμενη παράγραφος (μόνο για συνοχή): ${(paras[k + 1] || '-').slice(0, 300)}\n\nΣημειώσεις έρευνας (για έλεγχο γεγονότων):\n${(job.notes || '').slice(0, 12000)}\n\nΠΑΡΑΓΡΑΦΟΣ ΠΡΟΣ ΔΙΟΡΘΩΣΗ:\n${paras[k]}\n\nΓράψε ΜΟΝΟ τη διορθωμένη παράγραφο, χωρίς σχόλια.`;
      try { const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, temperature: 0.3, tier: budget.tierFor(byPara[k]), onWait }); results[k] = r.text.trim(); } catch { /* μένει η αρχική */ }
    }
  };
  await Promise.all([runOne(), runOne(), runOne()]);
  paras = paras.map((p, k) => { const r = results[k]; if (r === undefined || !r) return p; if (/^ΔΙΑΓΡΑΦΗ\.?$/i.test(r)) return null; return r; }).filter((p) => p !== null);
  let text = paras.join('\n\n');
  if (wide.length) {
    const prompt =
      `Παρακάτω είναι η ενότητα «${sec.heading}» της εργασίας «${job.title}». Εφάρμοσε ΜΟΝΟ τις διορθώσεις που ακολουθούν και κράτα όσο γίνεται ίδια όλα τα υπόλοιπα (δομή, ύφος, παραπομπές [n] και πίνακες). ΜΗΝ προσθέσεις προτάσεις για εικόνες, λεζάντες ή για τη δομή της εργασίας. Μην προσθέσεις νέα στοιχεία που δεν υπάρχουν στο κείμενο ή στις σημειώσεις έρευνας.\n\nΔιορθώσεις:\n` +
      wide.map((f, i) => `${i + 1}. [${f.category}]${f.quote ? ` «${f.quote}»` : ''} — ${f.problem} → ${f.fix}`).join('\n') +
      `\n\nΣημειώσεις έρευνας (για έλεγχο γεγονότων):\n${(job.notes || '').slice(0, 20000)}\n\nΚΕΙΜΕΝΟ ΕΝΟΤΗΤΑΣ:\n${text}\n\nΓράψε μόνο το διορθωμένο κείμενο της ενότητας, χωρίς τον τίτλο και χωρίς σχόλια.`;
    const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, temperature: 0.4, tier: budget.tierFor(wide), onWait });
    text = r.text;
  }
  return sanitizeSection(text, sec.heading);
}

async function styleCard(settings, sample, level, onWait) {
  const prompt =
    `Δείγμα κειμένου του σπουδαστή:\n"""\n${sample}\n"""\n\nΕπίπεδο στόχος: ${level}\n` +
    'Περίγραψε σε 4-6 προτάσεις το ύφος γραφής του (λεξιλόγιο, μήκος προτάσεων, πρόσωπο, τόνος, συνήθειες) ώστε άλλος συντάκτης να το μιμηθεί πιστά. ' +
    'Μόνο η περιγραφή, χωρίς εισαγωγή.';
  const r = await gemini({ ...ctx(settings), prompt, temperature: 0.3, tier: 'fast', onWait });
  return r.text.trim();
}

async function slides(settings, job, onWait) {
  const body = job.sections.map((s, i) => `#${i} ${s.heading}\n${String(s.text).replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, '').replace(/\s?\[\d+(?:\s*,\s*\d+)*\]/g, '').slice(0, 1800)}`).join('\n\n');
  const prompt =
    `Φτιάξε παρουσίαση PowerPoint για την εργασία «${job.title}» με ${job.slideCount} διαφάνειες περιεχομένου (χωρίς τίτλο, περιεχόμενα και πηγές· αυτά προστίθενται αυτόματα).\n` +
    'Κάθε διαφάνεια: σύντομος τίτλος (έως 6 λέξεις), 3-5 κουκκίδες των 5-12 λέξεων, ένα «takeaway» (μία πρόταση-κλειδί έως 16 λέξεις, το βασικό που πρέπει να θυμάται το κοινό) και σημειώσεις ομιλητή 2-3 προτάσεων για το τι θα πει προφορικά. ' +
    'Κάλυψε ΟΛΕΣ τις ενότητες με τη σειρά τους, συμπεριλαμβανομένων ασφάλειας και αντενδείξεων αν υπάρχουν· τα συμπεράσματα να είναι η τελευταία διαφάνεια. ' +
    'Χρησιμοποίησε ΜΟΝΟ πληροφορίες του κειμένου, χωρίς νέα στοιχεία. Μην βάλεις [[ΕΛΕΓΧΟΣ]] ούτε παραπομπές [n]. Άψογη ορθογραφία και τόνοι. Το "sectionIndex" είναι ο αριθμός της ενότητας (#0, #1...).\n' +
    'Απάντησε ΜΟΝΟ με JSON: [{"title":"","bullets":["",""],"takeaway":"","notes":"","sectionIndex":0}]\n\nΚείμενο εργασίας:\n' + body;
  if (onWait) onWait(`Σύνοψη ${job.sections.length} ενοτήτων σε ${job.slideCount} διαφάνειες`);
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, json: true, temperature: 0.4, onWait });
  const arr = parseJson(r.text);
  const clean = (t) => String(t || '').replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, '').replace(/\s?\[\d+(?:\s*,\s*\d+)*\]/g, '').trim();
  return (Array.isArray(arr) ? arr : arr.slides || []).map((s) => ({
    title: clean(s.title), bullets: (s.bullets || []).slice(0, 6).map(clean), takeaway: clean(s.takeaway), notes: clean(s.notes),
    sectionIndex: Number.isInteger(s.sectionIndex) ? s.sectionIndex : -1
  }));
}

async function diagram(settings, job, idx, onWait) {
  const sec = job.sections[idx];
  const text = String(sec.text || sec.points.join('. ')).replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, '').replace(/\s?\[\d+(?:\s*,\s*\d+)*\]/g, '').slice(0, 3500);
  const prompt =
    `Φτιάξε ένα απλό, καθαρό εκπαιδευτικό σχεδιάγραμμα σε SVG για την ενότητα «${sec.heading}» της εργασίας «${job.title}».\nΙδέα: ${sec.diagramIdea || 'διάγραμμα που συνοψίζει την ενότητα'}.\n` +
    'Κανόνες: ΜΟΝΟ πληροφορίες που υπάρχουν στο κείμενο παρακάτω (χωρίς νέα στοιχεία)· ελληνικές ετικέτες· <svg viewBox="0 0 1000 560" xmlns="http://www.w3.org/2000/svg">· ο πρώτος τίτλος στο πάνω μέρος· έως 8 ετικετημένα στοιχεία (κουτιά, βέλη, ομάδες)· γραμματοσειρά Arial, μέγεθος 22-28 για ετικέτες, κείμενο μέσα στα κουτιά χωρισμένο σε γραμμές ώστε να χωράει· χρώματα: σκούρο μπλε #1F3A5F, μπλε #2E86AB, ανοιχτό #E8F1F8, λευκό φόντο· καμία εξωτερική εικόνα, script ή γραμματοσειρά. ' +
    'Μην ζωγραφίσεις ανατομία ή ηλεκτρόδια πάνω σε σώμα. Απάντησε ΜΟΝΟ με τον κώδικα SVG, από <svg μέχρι </svg>.\n\nΚΕΙΜΕΝΟ ΕΝΟΤΗΤΑΣ:\n' + text;
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, temperature: 0.5, onWait });
  let svg = r.text.replace(/^```(?:svg|xml)?\s*/i, '').replace(/```\s*$/, '').trim();
  const a = svg.indexOf('<svg'), b = svg.lastIndexOf('</svg>');
  if (a < 0 || b < 0) throw new Error('Δεν δημιουργήθηκε σχεδιάγραμμα. Δοκίμασε ξανά.');
  svg = svg.slice(a, b + 6).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, '').replace(/(xlink:)?href="(?!#)[^"]*"/gi, '');
  svg = svg.replace(/<svg([^>]*)>/, (m, attrs) => '<svg' + attrs.replace(/\s(width|height)="[^"]*"/g, '') + ' width="1000" height="560">');
  return svg;
}


// ---------- Διαδραστική δόμηση ----------
const SEC_SHAPE = '{"heading":"...","points":["2-4 σημεία"],"imageQuery":"συγκεκριμένος αγγλικός όρος φωτογραφίας ή κενό","imageQuery2":"ευρύτερος αγγλικός όρος","diagramIdea":"απλό σχεδιάγραμμα που θα βοηθούσε ή κενό"}';
const normSec = (s) => ({ heading: String(s.heading || '').trim(), points: (s.points || []).map(String), imageQuery: s.imageQuery || '', imageQuery2: s.imageQuery2 || '', diagramIdea: s.diagramIdea || '' });
const ANGLES = { theory: 'θεωρητικά και εξηγητικά', example: 'με συγκεκριμένα παραδείγματα και εφαρμογές', compare: 'με σύγκριση (πλεονεκτήματα/μειονεκτήματα, επιλογές)', practical: 'πρακτικά, με βήματα και οδηγίες εφαρμογής' };

async function structures(settings, job, onWait) {
  const n = Math.min(10, Math.max(4, Math.round(job.pages / 1.5)));
  const prompt =
    `Θέμα: ${job.topic}\nΈκταση: περίπου ${job.pages} σελίδες, ${n} ενότητες (πρώτη «Εισαγωγή», τελευταία «Συμπεράσματα»).\n` +
    `Οδηγίες εκπαιδευτή: ${job.instructions || '-'}\n` + (job.myNotes ? `Δική μου εμπειρία: ${job.myNotes}\n` : '') +
    courseBlock(job) + `\nΣημειώσεις έρευνας:\n${(job.notes || '').slice(0, 12000)}\n\n` +
    'Πρότεινε 3 ΔΙΑΦΟΡΕΤΙΚΕΣ δομές για την εργασία (π.χ. χρονολογική, πρόβλημα→λύση, θεωρία→πράξη, σύγκριση). Η καθεμία με σύντομο όνομα, μία πρόταση περιγραφή και τις ενότητες. ' +
    `Απάντησε ΜΟΝΟ με JSON: {"options":[{"name":"","desc":"","sections":[${SEC_SHAPE}]}]}`;
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, json: true, temperature: 0.7, onWait });
  const j = parseJson(r.text);
  return (j.options || []).slice(0, 3).map((o) => ({ name: o.name || '', desc: o.desc || '', sections: (o.sections || []).map(normSec).filter((s) => s.heading) }));
}

async function fillSection(settings, job, heading, onWait) {
  const others = (job.sections || []).map((s) => `- ${s.heading}: ${(s.points || []).join('; ')}`).join('\n');
  const prompt =
    `Εργασία: «${job.title || job.topic}». Ο χρήστης θέλει νέα ενότητα με τίτλο «${heading}».\n` +
    `Υπάρχουσες ενότητες (μην τις επαναλάβεις):\n${others || '-'}\n` + courseBlock(job) +
    `\nΣημειώσεις έρευνας:\n${(job.notes || '').slice(0, 12000)}\n\n` +
    `Συμπλήρωσε την ενότητα. Κράτα τον τίτλο όπως τον έγραψε (διόρθωσε μόνο ορθογραφία). Απάντησε ΜΟΝΟ με JSON: ${SEC_SHAPE}`;
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, json: true, temperature: 0.5, tier: 'fast', onWait });
  const s = normSec(parseJson(r.text)); if (!s.heading) s.heading = heading; return s;
}

async function nextSuggestions(settings, job, onWait) {
  const have = (job.sections || []).map((s) => `- ${s.heading}: ${(s.points || []).join('; ')}`).join('\n');
  const prompt =
    `Εργασία: «${job.title || job.topic}».\nΥπάρχουσες ενότητες:\n${have || '(καμία ακόμη)'}\n` + courseBlock(job) +
    `\nΣημειώσεις έρευνας:\n${(job.notes || '').slice(0, 10000)}\n\nΠρότεινε 3 διαφορετικές ενότητες που θα ΣΥΜΠΛΗΡΩΝΑΝ την εργασία (όχι ό,τι υπάρχει ήδη, όχι εισαγωγή/συμπεράσματα). ` +
    `Για καθεμία: τίτλος, μία πρόταση «γιατί» και τα σημεία της. Απάντησε ΜΟΝΟ με JSON: {"options":[{"why":"","section":${SEC_SHAPE}}]}`;
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, json: true, temperature: 0.8, tier: 'fast', onWait });
  return (parseJson(r.text).options || []).slice(0, 3).map((o) => ({ why: o.why || '', section: normSec(o.section || {}) })).filter((o) => o.section.heading);
}

const REWRITE = { simple: 'με πιο απλά λόγια, για αναγνώστη χωρίς ειδικές γνώσεις', short: 'πιο σύντομα (περίπου στο μισό μήκος), κρατώντας τα βασικά', example: 'προσθέτοντας ΕΝΑ σύντομο συγκεκριμένο παράδειγμα (χωρίς επινοημένα στοιχεία, χωρίς αριθμούς που δεν υπάρχουν στις πηγές)', formal: 'με πιο επίσημο ακαδημαϊκό ύφος', human: 'με πιο φυσικό, ανθρώπινο ύφος: ποικίλο μήκος προτάσεων, απλές καθημερινές λέξεις αντί για φουσκωμένες εκφράσεις, χωρίς κλισέ και μηχανικές φράσεις (π.χ. «σε αυτό το πλαίσιο», «αξίζει να σημειωθεί», «συνοψίζοντας»), διαφορετικές αρχές προτάσεων, ίδιο ακριβώς νόημα και ίδια στοιχεία και παραπομπές, επίσημο αλλά ζωντανό', differ: 'με εντελώς διαφορετική διατύπωση: άλλες λέξεις, άλλη σειρά και δομή προτάσεων, ίδιο ακριβώς νόημα και ίδια στοιχεία (ώστε να μην μοιάζει με το πρωτότυπο), στο ίδιο περίπου μήκος' };
async function rewrite(settings, job, idx, text, mode, onWait) {
  const sec = job.sections[idx];
  const prompt =
    `Ξαναγράψε την παρακάτω παράγραφο της ενότητας «${sec.heading}» ${REWRITE[mode] || REWRITE.simple}. ` +
    'Κράτα το νόημα και τις παραπομπές [n] όπως είναι (μην βάλεις νέες). Μην προσθέσεις νέα στοιχεία. Άψογη ορθογραφία και τόνοι. Γράψε ΜΟΝΟ τη νέα παράγραφο.\n\n' + text;
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, temperature: 0.5, tier: 'fast', onWait });
  return r.text.trim();
}

// ---------- Σημειώσεις παρουσίασης ----------
const WPS = 2.0; // λέξεις ανά δευτερόλεπτο στην ομιλία
const wc = (t) => String(t || '').split(/\s+/).filter(Boolean).length;
async function speech(settings, job, onWait) {
  const minutes = Math.max(2, +job.minutes || 10);
  const sl = job.slides || [];
  const perSlide = Math.max(25, Math.round((minutes * 60 * WPS - 70) / Math.max(1, sl.length)));
  const clean = (t) => String(t || '').replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, '').replace(/\s?\[\d+(?:\s*,\s*\d+)*\]/g, '');
  const list = sl.map((s, i) => `#${i} ${s.title}\n- ${s.bullets.join('\n- ')}\nΒασικό: ${s.takeaway}\nΑπό το κείμενο: ${clean((job.sections[s.sectionIndex] || {}).text).slice(0, 900)}`).join('\n\n');
  const prompt =
    `Γράψε το σενάριο προφορικής παρουσίασης της εργασίας «${job.title}» διάρκειας ${minutes} λεπτών για σπουδαστή ΣΑΕΚ. Θα το διαβάσει ο ίδιος φωναχτά.\n` +
    `Για κάθε διαφάνεια γράψε περίπου ${perSlide} λέξεις σε φυσική προφορική γλώσσα, πρώτο πρόσωπο («θα δούμε», «όπως βλέπετε»), σύντομες προτάσεις, χωρίς να διαβάζει κουκκίδες αυτούσιες, με μια φυσική μετάβαση προς την επόμενη. ` +
    'Χρησιμοποίησε ΜΟΝΟ πληροφορίες του κειμένου, χωρίς νέα στοιχεία, χωρίς παραπομπές [n]. Άψογη ορθογραφία και τόνοι.\n' +
    'Επιπλέον: "opening" (2-3 προτάσεις καλωσορίσματος και θέματος για την πρώτη διαφάνεια τίτλου), "closing" (2-3 προτάσεις κλεισίματος) και "questions": 6 ερωτήσεις που πιθανόν να κάνει ο εκπαιδευτής, με σύντομη προτεινόμενη απάντηση βασισμένη στο κείμενο.\n' +
    'Απάντησε ΜΟΝΟ με JSON: {"opening":"","slides":[{"i":0,"script":""}],"closing":"","questions":[{"q":"","a":""}]}\n\nΔιαφάνειες:\n' + list;
  if (onWait) onWait(`Σενάριο ομιλίας για ${sl.length} διαφάνειες (~${minutes} λεπτά) και πιθανές ερωτήσεις`);
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, json: true, temperature: 0.6, onWait });
  const j = parseJson(r.text);
  const scripts = sl.map((_, i) => clean(((j.slides || []).find((x) => x.i === i) || (j.slides || [])[i] || {}).script).trim());
  const opening = clean(j.opening).trim(), closing = clean(j.closing).trim();
  const words = wc(opening) + wc(closing) + scripts.reduce((n, t) => n + wc(t), 0);
  return { opening, closing, scripts, questions: (j.questions || []).slice(0, 8).map((x) => ({ q: clean(x.q), a: clean(x.a) })), words, seconds: Math.round(words / WPS), minutes };
}

// ---------- Κάλυψη οδηγιών και γλωσσάριο ----------
async function coverage(settings, job, onWait) {
  if (!String(job.instructions || '').trim()) return [];
  const body = job.sections.map((s, i) => `#${i} ${s.heading}\n${String(s.text).slice(0, 2500)}`).join('\n\n');
  const words = countWords(job.sections);
  const prompt =
    `Οδηγίες εκπαιδευτή για την εργασία:\n«${job.instructions}»\n\nΧώρισε τις οδηγίες σε επιμέρους απαιτήσεις (π.χ. έκταση, δομή, θέματα που πρέπει να καλυφθούν, πηγές, ύφος, μορφοποίηση) και έλεγξε αν η εργασία τις καλύπτει. ` +
    `ΒΕΒΑΙΑ ΣΤΟΙΧΕΙΑ (θεώρησέ τα αληθή, μετρήθηκαν από το πρόγραμμα): το κείμενο έχει ${words} λέξεις (περίπου ${Math.max(1, Math.round(words / wordsPerPage(job.format)))} σελίδες Word)· μορφοποίηση που εφαρμόζεται αυτόματα στο Word: ${summary(job.format)}. ` +
    'Για απαιτήσεις έκτασης και μορφοποίησης (γραμματοσειρά, μέγεθος, διάστιχο, στοίχιση, περιθώρια, αρίθμηση σελίδων) σύγκρινέ τες ΜΟΝΟ με αυτά τα στοιχεία: ok αν ταιριάζουν, αλλιώς partial ή missing και γράψε τι διαφέρει. Μη λες ότι δεν μπορείς να ελέγξεις τη μορφοποίηση. ' +
    `Έκταση εργασίας: περίπου ${job.pages} σελίδες· ${job.sections.length} ενότητες. Απάντησε ΜΟΝΟ με JSON: [{"req":"η απαίτηση","status":"ok|partial|missing","note":"σύντομη εξήγηση, με τον αριθμό ενότητας όπου καλύπτεται","kind":"content ή format (format για γραμματοσειρά, διάστιχο, στοίχιση, περιθώρια, αρίθμηση)","section":αριθμός #ενότητας που πρέπει να καλύψει ή να διορθωθεί (null αν αφορά όλο το κείμενο ή μορφοποίηση),"fix":"συγκεκριμένη ενέργεια που λείπει (κενό αν status ok)"}]\n\nΕΡΓΑΣΙΑ:\n${body.slice(0, 40000)}`;
  if (onWait) onWait('Έλεγχος ότι καλύπτονται όλες οι οδηγίες του εκπαιδευτή');
  const r = await gemini({ ...ctx(settings), prompt, json: true, temperature: 0.1, tier: 'fast', onWait });
  const arr = parseJson(r.text);
  return (Array.isArray(arr) ? arr : []).map((x) => ({ req: String(x.req || ''), status: ['ok', 'partial', 'missing'].includes(x.status) ? x.status : 'partial', note: String(x.note || ''), kind: x.kind === 'format' ? 'format' : 'content', section: Number.isInteger(x.section) && job.sections[x.section] ? x.section : null, fix: String(x.fix || '') })).filter((x) => x.req);
}
async function glossary(settings, job, onWait) {
  const body = job.sections.map((s) => String(s.text).replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, '').replace(/\s?\[\d+(?:\s*,\s*\d+)*\]/g, '')).join('\n\n');
  const prompt = `Από το παρακάτω κείμενο εργασίας διάλεξε τους 8-10 βασικότερους τεχνικούς όρους που χρειάζονται εξήγηση και γράψε έναν σύντομο ορισμό (1-2 προτάσεις, απλά ελληνικά) για τον καθένα, ΜΟΝΟ με βάση το κείμενο. Απάντησε ΜΟΝΟ με JSON: [{"term":"","def":""}]\n\n${body.slice(0, 40000)}`;
  if (onWait) onWait('Φτιάχνω γλωσσάριο βασικών όρων');
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, json: true, temperature: 0.2, tier: 'fast', onWait });
  const arr = parseJson(r.text);
  return (Array.isArray(arr) ? arr : []).map((x) => ({ term: String(x.term || '').trim(), def: String(x.def || '').trim() })).filter((x) => x.term && x.def).slice(0, 10);
}

// Μορφοποίηση του Word από τις οδηγίες του εκπαιδευτή: πρώτα τοπικά (χωρίς δίκτυο), μετά το Gemini για ό,τι δεν βρέθηκε
const AI_FORMAT_KEYS = ['font', 'size', 'lineSpacing', 'align', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'indent', 'pageNumbers'];
async function formatFromInstructions(settings, job, onWait) {
  const text = String(job.instructions || '').trim();
  if (!text) return { format: {}, found: [], limits: {} };
  const loc = parseLocal(text);
  const raw = { ...loc.format }; const limits = { ...loc.limits };
  if (settings.apiKey) {
    try {
      if (onWait) onWait('Διαβάζω τη μορφοποίηση από τις οδηγίες του εκπαιδευτή…');
      const prompt =
        `Οδηγίες εκπαιδευτή για εργασία:\n«${text}»\n\nΒρες ΜΟΝΟ όσα ζητούνται ΡΗΤΑ για τη μορφοποίηση του εγγράφου Word. Βάλε null όπου δεν ζητείται ρητά· ΜΗΝ μαντεύεις και μην βάζεις τυπικές τιμές. ` +
        'Απάντησε ΜΟΝΟ με JSON: {"font": null ή όνομα γραμματοσειράς, "size": null ή μέγεθος σε pt, "lineSpacing": null ή πολλαπλάσιο (1, 1.15, 1.5, 2), "align": null ή "justify" (πλήρης στοίχιση) ή "left", "marginTop": null ή εκατοστά, "marginBottom": null ή εκατοστά, "marginLeft": null ή εκατοστά, "marginRight": null ή εκατοστά, "indent": null ή εσοχή πρώτης γραμμής σε εκατοστά, "pageNumbers": null ή true ή false, "maxWords": null ή αριθμός, "minWords": null ή αριθμός}';
      const r = await gemini({ ...ctx(settings), prompt, json: true, temperature: 0, tier: 'fast', onWait });
      const j = parseJson(r.text) || {};
      AI_FORMAT_KEYS.forEach((k) => { if (raw[k] === undefined && j[k] !== null && j[k] !== undefined && j[k] !== '') raw[k] = j[k]; });
      ['maxWords', 'minWords'].forEach((k) => { const v = Number(j[k]); if (limits[k] === undefined && Number.isFinite(v) && v > 0) limits[k] = Math.round(v); });
    } catch { /* μένει ό,τι βρέθηκε τοπικά */ }
  }
  const full = normalize(raw);
  const format = {};
  Object.keys(raw).forEach((k) => { if (k in full) format[k] = full[k]; });
  return { format, found: describe(format), limits };
}

// Αναγνώριση απαιτήσεων από το κείμενο που έδωσε ο καθηγητής (π.χ. αρχείο Word με θέματα και οδηγίες)
const loc2 = (pg, fallback) => (fallback || (Number.isFinite(pg) && pg >= 2 && pg <= 40 ? Math.round(pg) : null)); // η ρητή έκταση από τις οδηγίες υπερισχύει
async function parseBrief(settings, job, onWait) {
  const text = String(job.text || '').trim().slice(0, 15000);
  const loc = parseLocal(text);
  const base = { topics: [], instructions: text.slice(0, 3000), deadline: '', pages: localPages(text), format: loc.format, limits: loc.limits, found: loc.found, ai: false };
  if (!settings.apiKey || text.length < 20) return base;
  try {
    if (onWait) onWait('Διαβάζω το έγγραφο του καθηγητή και βρίσκω τις απαιτήσεις…');
    const prompt = `Παρακάτω είναι έγγραφο που έδωσε ο καθηγητής για εργασία σχολής.\n\n«${text}»\n\nΒρες: (1) τα ΘΕΜΑΤΑ εργασίας από τα οποία μπορεί να διαλέξει ο φοιτητής (αν δίνεται μόνο ένα θέμα, βάλε μόνο αυτό· αν δεν δίνεται θέμα, κενή λίστα), (2) τις ΟΔΗΓΙΕΣ και απαιτήσεις (έκταση, δομή, πηγές, μορφοποίηση, τι πρέπει να περιέχει) γραμμένες σύντομα και καθαρά ως ένα κείμενο, χωρίς τα θέματα, (3) προθεσμία παράδοσης αν αναφέρεται, (4) αριθμό σελίδων αν ζητείται. ΜΗΝ επινοήσεις τίποτα που δεν γράφει το έγγραφο. Απάντησε ΜΟΝΟ με JSON: {"topics":["..."],"instructions":"...","deadline":"" ,"pages":null ή αριθμός}`;
    const r = await gemini({ ...ctx(settings), prompt, json: true, temperature: 0, tier: 'fast', onWait });
    const j = parseJson(r.text) || {};
    const topics = (Array.isArray(j.topics) ? j.topics : []).map((x) => String(x).trim()).filter((x) => x.length > 3).slice(0, 12);
    const ins = String(j.instructions || '').trim();
    const pg = Number(j.pages);
    return { ...base, topics, instructions: ins || base.instructions, deadline: String(j.deadline || '').trim(), pages: loc2(pg, base.pages), ai: true };
  } catch { return base; }
}

// Συνομιλία με τον χρήστη: απαντά σε ερωτήσεις και προτείνει ενέργειες που εφαρμόζει η εφαρμογή
async function chat(settings, p, onWait) {
  const c = p.context || {};
  const secs = (c.sections || []).map((x, i) => `### Ενότητα ${i + 1} — ${x.heading}\n${String(x.text || '(δεν έχει γραφτεί ακόμα)').slice(0, 7000)}`).join('\n\n');
  const hist = (p.messages || []).slice(-12).map((m) => `${m.role === 'user' ? 'ΧΡΗΣΤΗΣ' : 'ΒΟΗΘΟΣ'}: ${m.text}`).join('\n');
  const prompt =
    `Είσαι ο βοηθός συνομιλίας της εφαρμογής «Βοηθός Εργασιών» για σπουδαστή ΣΑΕΚ. Μιλάς απλά, φιλικά, σύντομα, στα ελληνικά (μονοτονικό). Ο χρήστης μπορεί να ρωτήσει κάτι ή να ζητήσει αλλαγή στην εργασία του.\n\n` +
    `ΚΑΤΑΣΤΑΣΗ ΕΡΓΑΣΙΑΣ\nΒήμα εφαρμογής (0-5): ${c.step} (${c.stepName})\nΘέμα: ${c.topic || '—'}\nΤίτλος: ${c.title || '—'}\nΟδηγίες εκπαιδευτή: ${String(c.instructions || '—').slice(0, 2500)}\nΕρωτήσεις του εκπαιδευτή που αναγνωρίστηκαν: ${(extractQuestions(c.instructions).map((q, i) => (i + 1) + '. ' + q).join(' | ')) || 'καμία'}\nΜορφοποίηση Word τώρα: ${c.formatSummary || '—'}\nΔιαθέσιμα χρώματα (palette): ${(c.palettes || []).join(', ')}\nΣτυλ εξωφύλλου (coverStyle): ${(c.covers || []).join(', ')}\n\n` +
    `ΚΕΙΜΕΝΟ ΤΗΣ ΕΡΓΑΣΙΑΣ (ενότητες με αριθμό)\n${secs || '(δεν υπάρχουν ενότητες ακόμα)'}\n\n` +
    `ΣΥΝΟΜΙΛΙΑ ΜΕΧΡΙ ΤΩΡΑ\n${hist || '—'}\n\n` +
    'ΟΔΗΓΙΕΣ: Απάντησε στο τελευταίο μήνυμα του χρήστη. Αν ζητά αλλαγή που μπορείς να κάνεις, βάλε την στο "actions". Αν απλά ρωτά, ή η αλλαγή δεν είναι σαφής, βάλε "actions": [] και ρώτα ό,τι χρειάζεται. ' +
    'Επιτρεπόμενες ενέργειες:\n' +
    '- {"type":"edit_section","index":αριθμός ενότητας όπως φαίνεται παραπάνω (ξεκινά από 1),"text":"ΟΛΟΚΛΗΡΟ το νέο κείμενο της ενότητας"}: κρατάς τη μορφή του κειμένου όπως είναι (## υπότιτλοι, **έντονα**, λίστες με - , πίνακες με |), κρατάς τις παραπομπές [n] και τους ισχυρισμούς όπως είναι, και αλλάζεις ΜΟΝΟ ό,τι ζητήθηκε.\n' +
    '- {"type":"replace","find":"ακριβές κομμάτι","replace":"νέο κομμάτι"}: αντικατάσταση σε όλο το κείμενο.\n' +
    '- {"type":"format","changes":{...}}: κλειδιά μόνο από: font, size (pt), lineSpacing (1, 1.15, 1.5, 2), align ("justify" ή "left"), marginTop, marginBottom, marginLeft, marginRight (cm), indent (cm), pageNumbers (true/false), blackHeadings (true/false), coverStyle, palette.\n' +
    '- {"type":"title","text":"νέος τίτλος εργασίας"}.\n' +
    '- {"type":"add_section","index":θέση (1 = πρώτη· ο αριθμός που θα έχει η νέα ενότητα),"heading":"τίτλος","points":["τι θα καλύψει"]}: προσθέτει νέα ενότητα και την γράφει η εφαρμογή.\n' +
    '- {"type":"remove_section","index":αριθμός}: διαγράφει ενότητα (μπορεί να αναιρεθεί).\n' +
    '- {"type":"move_section","from":αριθμός,"to":αριθμός}: αλλάζει τη σειρά.\n' +
    '- {"type":"rename_section","index":αριθμός,"heading":"νέος τίτλος"}.\n' +
    '- {"type":"write_section","index":αριθμός}: γράφει από την αρχή (ή ξαναγράφει) ΟΛΟΚΛΗΡΗ την ενότητα με βάση τις πηγές· χρησιμοποίησέ το όταν η ενότητα είναι άδεια ή ζητείται να γραφτεί ξανά από την αρχή.\n' +
    '- {"type":"rebuild"}: φτιάχνει ξανά ΟΛΟ το περίγραμμα και ξαναγράφει ΟΛΕΣ τις ενότητες (κρατά τις πηγές). Χρησιμοποίησέ το όταν ζητά να ξαναφτιαχτεί η εργασία ή να αλλάξει η δομή συνολικά· αν οι οδηγίες περιέχουν ερωτήσεις, η νέα δομή θα έχει μία ενότητα ανά ερώτηση.\n' +
    '- {"type":"goto","step":αριθμός 0-5}: μετάβαση σε βήμα, μόνο αν το ζητήσει.\n' +
    'ΚΑΝΟΝΕΣ: Μην επινοείς στοιχεία, ονόματα, αριθμούς ή πηγές. ΣΗΜΑΝΤΙΚΟ: βάλε στο actions ΜΟΝΟ ό,τι μπορεί πράγματι να γίνει με τις ενέργειες παραπάνω· μην ισχυρίζεσαι στο reply κάτι που δεν έβαλες στο actions. Αν δεν υπάρχει κείμενο ακόμα, μην βάλεις edit_section· εξήγησε ότι θα γίνει όταν γραφτεί. Αν ζητήσει κάτι που δεν γίνεται με τις ενέργειες, εξήγησε με απλά λόγια πού το κάνει μόνος του στην εφαρμογή. Το "reply" λέει σε 1-3 φράσεις τι έκανες ή απαντά στην ερώτηση, χωρίς markdown.\n' +
    'Απάντησε ΜΟΝΟ με JSON: {"reply":"…","actions":[…]}';
  const r = await gemini({ ...ctx(settings), system: 'Είσαι χρήσιμος, ακριβής και σύντομος βοηθός. Απαντάς πάντα με έγκυρο JSON.', prompt, json: true, temperature: 0.4, tier: 'smart', onWait });
  const j = parseJson(r.text) || {};
  return { reply: String(j.reply || '').trim() || 'Δεν κατάλαβα καλά. Μπορείς να το πεις αλλιώς;', actions: Array.isArray(j.actions) ? j.actions.slice(0, 12) : [] };
}

// Εκτίμηση βαθμού από τις οδηγίες/κριτήρια του εκπαιδευτή (ιδέα: «Grade Preview» του Grammarly)
async function grade(settings, job, onWait) {
  const secs = (job.sections || []).map((s, i) => `### ${i}. ${s.heading}\n${String(s.text || '(άδεια)').slice(0, 4500)}`).join('\n\n');
  const words = countWords(job.sections);
  const used = (job.sources || []).filter((x) => x.use).length;
  const prompt =
    `Είσαι δίκαιος αλλά απαιτητικός εκπαιδευτής ΣΑΕΚ και βαθμολογείς εργασία σπουδαστή.\nΘέμα: ${job.topic || job.title}\nΜάθημα: ${(job.profile || {}).course || '-'}\nΟδηγίες/κριτήρια του εκπαιδευτή: ${String(job.instructions || 'δεν δόθηκαν ειδικά κριτήρια· χρησιμοποίησε τα γενικά κριτήρια σχολής').slice(0, 3000)}\n` +
    `ΜΕΤΡΗΜΕΝΑ ΣΤΟΙΧΕΙΑ (αληθή): ${words} λέξεις· ${(job.sections || []).length} ενότητες· ${used} πηγές· μορφοποίηση Word: ${summary(job.format)}.\n\nΚΕΙΜΕΝΟ:\n${secs.slice(0, 45000)}\n\n` +
    'Δώσε ΕΚΤΙΜΗΣΗ βαθμού από 1 έως 10 (δεν ξέρεις τον πραγματικό βαθμό· μη φουσκώνεις, βάλε ρεαλιστικό βαθμό και εξήγησε). Βαθμολόγησε τα κριτήρια: «Κάλυψη των οδηγιών», «Δομή και οργάνωση», «Περιεχόμενο και ακρίβεια», «Ύφος και γλώσσα», «Πηγές και παραπομπές», «Μορφοποίηση». ' +
    'Πρότεινε μέχρι 5 συγκεκριμένες βελτιώσεις με τη μεγαλύτερη επίδραση στον βαθμό, σε σειρά προτεραιότητας. ' +
    'Απάντησε ΜΟΝΟ με JSON: {"score":αριθμός με ένα δεκαδικό,"summary":"2 προτάσεις: τι πάει καλά και τι κοστίζει περισσότερο βαθμό","criteria":[{"name":"…","score":1-10,"comment":"μία σύντομη πρόταση"}],"improvements":[{"section":αριθμός #ενότητας ή null,"action":"τι να γίνει, σε απλά ελληνικά","fix":"οδηγία προς τον συντάκτη για τη διόρθωση της ενότητας"}]}';
  if (onWait) onWait('Εκτιμώ τον βαθμό με βάση τα κριτήρια του εκπαιδευτή…');
  const r = await gemini({ ...ctx(settings), prompt, json: true, temperature: 0.2, tier: 'smart', onWait });
  const j = parseJson(r.text) || {};
  const sc = (v) => Math.max(1, Math.min(10, Math.round(Number(v) * 10) / 10 || 5));
  return { score: sc(j.score), summary: String(j.summary || ''), criteria: (Array.isArray(j.criteria) ? j.criteria : []).map((c) => ({ name: String(c.name || ''), score: sc(c.score), comment: String(c.comment || '') })).filter((c) => c.name).slice(0, 8),
    improvements: (Array.isArray(j.improvements) ? j.improvements : []).map((x) => ({ section: Number.isInteger(x.section) && job.sections[x.section] ? x.section : null, action: String(x.action || ''), fix: String(x.fix || x.action || '') })).filter((x) => x.action).slice(0, 6) };
}

// Πρόταση συνέχειας παραγράφου (ιδέα: autocomplete του Jenni AI): ο χρήστης αποδέχεται ή απορρίπτει
async function continueText(settings, job, idx, paraText, onWait) {
  const sec = job.sections[idx] || { heading: '' };
  const prompt =
    `Συνέχισε την παρακάτω παράγραφο της ενότητας «${sec.heading}» με 1-2 φυσικές προτάσεις που ακολουθούν λογικά. Μην επαναλάβεις όσα ήδη γράφτηκαν και μην προσθέσεις στοιχεία, αριθμούς ή ονόματα που δεν υπάρχουν στις σημειώσεις έρευνας. ` +
    'Μην βάλεις νέες παραπομπές. Γράψε ΜΟΝΟ τις νέες προτάσεις, χωρίς εισαγωγή.\n\nΠΑΡΑΓΡΑΦΟΣ:\n' + paraText + '\n\nΣΗΜΕΙΩΣΕΙΣ ΕΡΕΥΝΑΣ:\n' + String(job.notes || '').slice(0, 6000);
  const r = await gemini({ ...ctx(settings), system: systemPrompt(settings), prompt, temperature: 0.6, tier: 'fast', onWait });
  return r.text.trim().replace(/^["«]|["»]$/g, '');
}

// Βρες πηγή για μια πρόταση (ιδέα: «Citation Finder» του Grammarly): αναζήτηση στο ίντερνετ και έλεγχος αν η πρόταση στηρίζεται
async function findSource(settings, p, onWait) {
  const prompt =
    `Θέμα εργασίας: ${p.topic || '-'}\nΠρόταση από την εργασία: «${p.sentence}»\n\nΚάνε αναζήτηση στο διαδίκτυο για αξιόπιστες πηγές (επιστημονικά περιοδικά, επίσημοι φορείς, πανεπιστήμια) που στηρίζουν ή διαψεύδουν την πρόταση. ` +
    'Απάντησε σε 2-3 φράσεις στα ελληνικά: επιβεβαιώνεται η πρόταση από τις πηγές που βρήκες; Αν είναι ανακριβής ή υπερβολική, πες τι να διορθωθεί. Μην επινοείς στοιχεία.';
  if (onWait) onWait('Αναζητώ πηγή που στηρίζει την πρόταση…');
  const r = await gemini({ ...ctx(settings), prompt, search: true, temperature: 0.2, onWait });
  const out = [];
  for (const s of (r.sources || []).slice(0, 6)) {
    const uri = await resolveUri(s.uri); const c = scholar.classifyWeb(uri);
    out.push({ kind: 'web', title: s.title || uri, uri, use: true, rel: c.rel, relLabel: c.relLabel });
  }
  return { verdict: r.text.trim(), sources: out };
}

module.exports = { grade, continueText, findSource, chat, parseBrief, formatFromInstructions, countWords, coverage, glossary, structures, fillSection, nextSuggestions, rewrite, speech, ANGLES, diagram, scholarQueries, research, outline, section, styleCard, slides, review, fixSection };
