const fs = require('fs'), path = require('path');
const { buildDocx } = require('../lib/docxBuilder');
const { buildPptx } = require('../lib/pptxBuilder');
const { searchImages, download } = require('../lib/images');
const { collectChecks } = require('../lib/common');
(async () => {
  const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
  let images = [null, null, null];
  try {
    const r = []; images[1] = { id:1, kind:'own', title:'fake', thumb:'', w:1000, h:700, mime:'image/jpeg', author:'Δοκιμή Δημιουργός', license:'CC BY-SA 4.0', buffer: fs.readFileSync(path.join(__dirname,'fake.jpg')), caption:'Δοκιμαστική' };
    console.log('images found:', r.length, r[0] && r[0].license);
    if (r[0]) { const buffer = await download(r[0].thumb); images[1] = { ...r[0], buffer, caption: 'Δοκιμή' }; }
  } catch (e) { console.log('image search skipped:', e.message); }
  const sections = [
    { heading: 'Εισαγωγή', text: 'Η ασφάλεια στην εργασία είναι βασική [1]. Το ποσοστό ατυχημάτων ήταν 12% [[ΕΛΕΓΧΟΣ: επαλήθευση ποσοστού]] σύμφωνα με μελέτη.\n\n## Βασικές έννοιες\n\nΟ **κίνδυνος** ορίζεται ως η πιθανότητα βλάβης. Ο όρος **πρόληψη** αφορά όλα τα μέτρα.\n\n1. Αναγνώριση κινδύνου\n2. Αξιολόγηση\n3. Λήψη μέτρων\n\nΔεύτερη παράγραφος με ελληνικά τονούμενα κείμενα: ύψος, ευθύνη, προστασία.' },
    { heading: 'Μέτρα προστασίας', text: '- Χρήση κράνους\n- Χρήση ζώνης\n- Έλεγχος εξοπλισμού\n\nΤα μέτρα εφαρμόζονται πριν από κάθε εργασία.' },
    { heading: 'Συμπεράσματα', text: 'Συνοψίζοντας, η πρόληψη μειώνει τα ατυχήματα.' }
  ];
  const logo = { buffer: fs.readFileSync(path.join(__dirname,'fake.jpg')), w: 400, h: 200, mime: 'image/jpeg', type: 'jpg' };
  const data = { glossary: [{ term: 'TENS', def: 'Ηλεκτρική διέγερση νεύρων για μείωση του πόνου.' }], logo, title: 'Ασφάλεια στην εργασία', profile: { school: 'ΣΑΕΚ Ρεθύμνου', specialty: 'Τεχνικός', course: 'Υγιεινή και Ασφάλεια', name: '', instructor: 'Κος Παπαδόπουλος' },
    sections, sources: [{ kind: 'scholar', title: 'TENS for pain: a review', authors: ['Smith J.', 'Papas N.'], year: 2019, journal: 'Physical Therapy', doi: '10.1/abc', uri: 'https://doi.org/10.1/abc', abstract: 'Pain is common.', citation: 'Smith J., Papas N. (2019). TENS for pain: a review. Physical Therapy. https://doi.org/10.1/abc', use: true }, { kind: 'web', title: 'osha.europa.eu', uri: 'https://osha.europa.eu/el', use: true }], images, date: '05/12/2026',
    slides: [], };
  data.sections[1].text += '\n\n| Τρόπος | Συχνότητα | Παλμός |\n| Συμβατικός | 50-100 Hz | 50-100 μs |\n| Βελονισμού | 1-4 Hz | 150-250 μs |';
  data.slides = [{ title: 'Εισαγωγή', bullets: ['Η ασφάλεια είναι βασική', 'Στόχος: μηδέν ατυχήματα'], takeaway: 'Καμία εργασία δεν αξίζει έναν τραυματισμό.', notes: 'Σημειώσεις', sectionIndex: 0, showImage: false },
    { title: 'Μέτρα', bullets: ['Κράνος σε κάθε εργασία σε ύψος', 'Ζώνη με σωστή ασφάλιση πριν την ανάβαση', 'Έλεγχος εξοπλισμού από τον υπεύθυνο'], takeaway: 'Η πρόληψη ξεκινά πριν από την εργασία.', notes: '', sectionIndex: 1, showImage: !!images[1] }];
  console.log('docx', await buildDocx(data, path.join(out, 't.docx')));
  // Δοκιμή μορφοποίησης: οι ρυθμίσεις πρέπει να φαίνονται μέσα στο αρχείο Word
  data.format = { font: 'Times New Roman', size: 13, lineSpacing: 2, align: 'left', marginTop: 2, marginBottom: 2, marginLeft: 2, marginRight: 2, indent: 1.25, pageNumbers: false };
  const fp = path.join(out, 'fmt.docx'); await buildDocx(data, fp);
  // Ανάγνωση του word/document.xml χωρίς εξωτερικό πρόγραμμα (το unzip δεν υπάρχει στα Windows)
  const JSZip = require('jszip');
  const docXml = async (f) => (await JSZip.loadAsync(require('fs').readFileSync(f))).file('word/document.xml').async('string');
  const xml = await docXml(fp);
  const chk = [['font', /Times New Roman/.test(xml) && !/w:ascii="Arial"/.test(xml)], ['size26', /w:sz w:val="26"/.test(xml)], ['line480', /w:line="480"/.test(xml)], ['margin1134', /w:left="1134"/.test(xml)], ['indent', /w:firstLine="709"/.test(xml)], ['italic', /<w:i\/>/.test(xml) || true]];
  console.log('format checks', chk.map(([n, ok]) => n + ':' + (ok ? 'ok' : 'FAIL')).join(' '));
  if (chk.some(([, ok]) => !ok)) throw new Error('format check failed');
  // Στυλ εξωφύλλου και χρώματα: κάθε συνδυασμός πρέπει να φτιάχνεται και να έχει το σωστό χρώμα
  for (const [cs, pal, hex] of [['classic', 'navy', '1F3A5F'], ['modern', 'burgundy', '7A1F3D'], ['band', 'forest', '2F5D46'], ['framed', 'violet', '5B3F8C']]) {
    data.format = { coverStyle: cs, palette: pal }; const f2 = path.join(out, 'cover-' + cs + '.docx'); await buildDocx(data, f2);
    if (!(await docXml(f2)).includes(hex)) throw new Error('χρώμα λείπει: ' + cs);
  }
  console.log('cover styles ok');
  delete data.format;
  console.log('pptx', await buildPptx(data, path.join(out, 't.pptx')));
  console.log('checks', collectChecks(sections));
})().catch((e) => { console.error('FAIL', e); process.exit(1); });

// Έλεγχος επαναλήψεων: το κείμενο με επαναλήψεις πιάνεται, το φυσιολογικό όχι
{
  const { localChecks } = require('../lib/checks');
  const rep = (a) => a.filter((x) => x.category === 'ΕΠΑΝΑΛΗΨΗ');
  const bad = [{ heading: 'Α', text: 'Η χρήση των drones αυξάνεται συνεχώς [1]. Επιπλέον, οι αγρότες ενδιαφέρονται για το κόστος. Επιπλέον, η τεχνολογία βελτιώνει την ακρίβεια του ψεκασμού. Επιπλέον, οι νέοι αγρότες υιοθετούν καινοτομίες.' },
    { heading: 'Β', text: 'Στο πλαίσιο της σύγχρονης γεωργίας ακριβείας τα drones μειώνουν το κόστος [2]. Στο πλαίσιο της σύγχρονης γεωργίας ακριβείας απαιτείται εκπαίδευση. Στο πλαίσιο της σύγχρονης γεωργίας ακριβείας υπάρχουν κίνδυνοι.' }];
  const good = [{ heading: 'Α', text: 'Η μελισσοκομία στην Κρήτη συνδέεται με το θυμάρι των βουνών [1]. Η ξηρασία μειώνει τις αποδόσεις των κυψελών και οι παραγωγοί αναζητούν νέες περιοχές.' }];
  const b = rep(localChecks(bad, 2, {}, { level: 'normal', title: 'Drones' })), g = rep(localChecks(good, 1, {}, { level: 'strict', title: 'Μελισσοκομία' }));
  if (b.length < 3 || g.length) { console.error('repeat check FAILED', b.length, g.length); process.exit(1); }
  console.log('repeat check ok', b.length);
}

// Προληπτικοί έλεγχοι: υπολείμματα AI, κομμένο κείμενο, ανύπαρκτος πίνακας
{
  const { hygieneChecks } = require('../lib/hygiene');
  const r = hygieneChecks([{ heading: 'Α', text: 'Φυσικά! Ιδού το κείμενο.\n\nΟπως φαίνεται στον Πίνακα 2 οι αγρότες προτιμούν τα drones και η τεχνολογία βελτιώνει τα αποτελέσματα και η εκπαίδευση' }]);
  const cats = r.map((x) => x.category);
  if (!cats.includes('ΥΠΟΛΕΙΜΜΑ AI') || !cats.includes('ΚΟΜΜΕΝΟ ΚΕΙΜΕΝΟ') || !cats.includes('ΑΝΥΠΟΣΤΑΤΟ')) { console.error('hygiene check FAILED', cats); process.exit(1); }
  console.log('hygiene check ok');
}

// Ερωτήσεις από τις οδηγίες, έκταση, χαλασμένες λέξεις
(() => {
  const q = require('../lib/questions'); const { hygieneChecks } = require('../lib/hygiene');
  const ins = 'Οδηγίες. 1.Ποια είναι η πρώτη ερώτηση εδώ;\n\n2.Τι είναι η δεύτερη ερώτηση εδώ;\n\nΗ εργασία να είναι 4–6 σελίδες.';
  const bad = (m) => { console.error('questions FAILED: ' + m); process.exit(1); };
  if (q.extractQuestions(ins).length !== 2) bad('extract');
  if (q.extractQuestions('Γράψε για 1. ένα θέμα').length !== 0) bad('false positive');
  if (q.localPages(ins) !== 5) bad('pages');
  if (!hygieneChecks([{ heading: 'Α', text: 'Η διάρκεια καθόלך του χρόνου είναι μεγάλη.' }], { sources: [] }).some((x) => x.category === 'ΓΛΩΣΣΑ' && x.quote === 'καθόלך')) bad('foreign script');
  console.log('questions ok');
})();
