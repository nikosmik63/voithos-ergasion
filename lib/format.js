// Μορφοποίηση εγγράφου Word: προεπιλογές, κανονικοποίηση και ανάγνωση από τις οδηγίες του εκπαιδευτή

const FONTS = ['Times New Roman', 'Arial', 'Calibri', 'Cambria', 'Verdana', 'Tahoma', 'Georgia', 'Garamond', 'Century Gothic', 'Trebuchet MS', 'Comic Sans MS'];

// Οι προεπιλογές ταιριάζουν με την εμφάνιση που είχε το Word πριν προστεθεί η μορφοποίηση
const DEFAULT_FORMAT = {
  font: 'Arial', size: 12, lineSpacing: 1.5, align: 'justify',
  marginTop: 2.5, marginBottom: 2.5, marginLeft: 3, marginRight: 2.5,
  spaceAfter: 8, indent: 0, blackHeadings: false, pageNumbers: true, headerTitle: true,
  coverStyle: 'classic', palette: 'navy'
};

const NUM = { size: [8, 20], lineSpacing: [1, 3], marginTop: [0.5, 6], marginBottom: [0.5, 6], marginLeft: [0.5, 6], marginRight: [0.5, 6], spaceAfter: [0, 24], indent: [0, 3] };
const toNum = (v) => parseFloat(String(v).replace(',', '.'));

const { PALETTES, COVERS } = require('./theme');
const COVER_KEYS = Object.keys(COVERS), PALETTE_KEYS = Object.keys(PALETTES);

// Επιστρέφει πλήρη, έγκυρη μορφοποίηση (τιμές εκτός ορίων διορθώνονται, άγνωστα πεδία αγνοούνται)
function normalize(f) {
  const src = f && typeof f === 'object' ? f : {};
  const out = { ...DEFAULT_FORMAT };
  const font = String(src.font || '').trim();
  if (font) out.font = FONTS.find((n) => n.toLowerCase() === font.toLowerCase()) || font.slice(0, 40);
  Object.keys(NUM).forEach((k) => {
    const n = toNum(src[k]);
    if (Number.isFinite(n)) out[k] = Math.min(NUM[k][1], Math.max(NUM[k][0], n));
  });
  if (COVER_KEYS.includes(src.coverStyle)) out.coverStyle = src.coverStyle;
  if (PALETTE_KEYS.includes(src.palette)) out.palette = src.palette;
  if (src.align === 'justify' || src.align === 'left') out.align = src.align;
  ['blackHeadings', 'pageNumbers', 'headerTitle'].forEach((k) => { if (typeof src[k] === 'boolean') out[k] = src[k]; });
  return out;
}

// Λέξεις ανά σελίδα Word· η βάση (330) αντιστοιχεί σε 12pt με διάστιχο 1,5
function wordsPerPage(f) {
  const x = normalize(f);
  return Math.round(330 * Math.pow(12 / x.size, 2) * (1.5 / x.lineSpacing));
}

const strip = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const parseNum = (s) => {
  const t = String(s).trim();
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return parseInt(t.replace(/\./g, ''), 10); // 2.000 → 2000
  return toNum(t);
};

// Διαβάζει από το κείμενο των οδηγιών ό,τι ζητείται ρητά (χωρίς δίκτυο και χωρίς κλειδί)
function parseLocal(text) {
  const raw = String(text || '').replace(/\s+/g, ' ');
  const n = strip(raw);
  const format = {}; const limits = {};

  // γραμματοσειρά
  const aliases = [...FONTS.map((x) => [x, new RegExp(x.toLowerCase().replace(/ /g, '\\s*'))]), ['Times New Roman', /\btimes\b/], ['Times New Roman', /ταιμς\s*νιου\s*ρομαν/]];
  const hit = aliases.sort((a, b) => b[0].length - a[0].length).find(([, re]) => re.test(n));
  if (hit) {
    format.font = hit[0];
    const m = new RegExp(hit[1].source + '[\\s,:;\\-–(]*(?:μεγεθος\\s*)?(\\d{1,2})(?![\\d.,]\\d)(?!\\s*(?:εκ|cm|λεξ|σελ))').exec(n);
    if (m && +m[1] >= 8 && +m[1] <= 20) format.size = +m[1];
  }
  if (format.size === undefined) {
    const m = /(?:μεγεθος|γραμματοσειρα|γραμματα|font)[^.;\d]{0,25}(\d{1,2})(?![\d.,]\d)(?:\s*(?:pt|στ|στιγμ))?/.exec(n) || /(\d{1,2})\s*(?:pt|στιγμ[ηε]ς?|στ\.)(?!\w)/.exec(n);
    if (m && +m[1] >= 8 && +m[1] <= 20) format.size = +m[1];
  }

  // διάστιχο
  let ls;
  let m = /(\d(?:[.,]\d+)?)\s*(?:γραμμ\w*\s*)?(?:διαστιχο|διαστημα\s*γραμμ)/.exec(n) || /(?:διαστιχο|διαστημα\s*γραμμ\w*)\s*[:\-–=]?\s*(\d(?:[.,]\d+)?)/.exec(n);
  if (m) ls = toNum(m[1]);
  else if (/(μονο|απλο)\s*διαστιχο|διαστιχο\s*(μονο|απλο)/.test(n)) ls = 1;
  else if (/(διπλο)\s*διαστιχο|διαστιχο\s*διπλο/.test(n)) ls = 2;
  else if (/(εναμιση|ενα\s*και\s*μισο)\s*διαστιχο|διαστιχο\s*(εναμιση|ενα\s*και\s*μισο)/.test(n)) ls = 1.5;
  if (ls && ls >= 1 && ls <= 3) format.lineSpacing = ls;

  // στοίχιση
  if (/πληρη[ςσ]?\s*στοιχιση|πληρω[ςσ]\s*στοιχισμεν|στοιχιση\s*(και\s*)?στις\s*δυο|justif/.test(n)) format.align = 'justify';
  else if (/αριστερη\s*στοιχιση|στοιχιση\s*αριστερα|στοιχισμεν\w*\s*αριστερα/.test(n)) format.align = 'left';

  // περιθώρια και εσοχή
  m = /περιθωρι\w*[^.;]{0,40}?(\d(?:[.,]\d+)?)\s*(?:εκ|cm)/.exec(n);
  if (m) { const v = toNum(m[1]); ['marginTop', 'marginBottom', 'marginLeft', 'marginRight'].forEach((k) => { format[k] = v; }); }
  m = /εσοχ\w*[^.;]{0,30}?(\d(?:[.,]\d+)?)\s*(?:εκ|cm)/.exec(n);
  if (m) format.indent = toNum(m[1]);

  // αρίθμηση σελίδων
  if (/χωρις\s*αριθμηση\s*σελιδ|μη\s*αριθμημενε/.test(n)) format.pageNumbers = false;
  else if (/αριθμηση\s*σελιδ|αριθμημενε\w*\s*σελιδ/.test(n)) format.pageNumbers = true;

  // όριο λέξεων
  m = /(?:μεχρι|εως|το\s*πολυ|μεγιστο\w*|max\w*)[^.\d]{0,20}?(\d[\d.]*)\s*λεξει/.exec(n);
  if (m) limits.maxWords = parseNum(m[1]);
  m = /(?:τουλαχιστον|ελαχιστο\w*|min\w*)[^.\d]{0,20}?(\d[\d.]*)\s*λεξει/.exec(n);
  if (m) limits.minWords = parseNum(m[1]);
  m = /(\d[\d.]*)\s*[-–]\s*(\d[\d.]*)\s*λεξει/.exec(n);
  if (m) { limits.minWords = parseNum(m[1]); limits.maxWords = parseNum(m[2]); }

  const clean = normalize({ ...DEFAULT_FORMAT, ...format });
  const picked = {}; Object.keys(format).forEach((k) => { picked[k] = clean[k]; });
  return { format: picked, limits, found: describe(picked) };
}

const ALIGN_EL = { justify: 'πλήρης στοίχιση', left: 'αριστερή στοίχιση' };
// Περιγραφή των πεδίων που βρέθηκαν, για να τα δει ο χρήστης
function describe(f) {
  const out = [];
  if (f.font) out.push(`γραμματοσειρά ${f.font}`);
  if (f.size !== undefined) out.push(`μέγεθος ${f.size}`);
  if (f.lineSpacing !== undefined) out.push(`διάστιχο ${String(f.lineSpacing).replace('.', ',')}`);
  if (f.align) out.push(ALIGN_EL[f.align]);
  const mg = ['marginTop', 'marginBottom', 'marginLeft', 'marginRight'].filter((k) => f[k] !== undefined);
  if (mg.length === 4 && mg.every((k) => f[k] === f.marginTop)) out.push(`περιθώρια ${String(f.marginTop).replace('.', ',')} εκ.`);
  else if (mg.length) out.push('περιθώρια');
  if (f.indent !== undefined) out.push(`εσοχή ${String(f.indent).replace('.', ',')} εκ.`);
  if (f.pageNumbers !== undefined) out.push(f.pageNumbers ? 'αρίθμηση σελίδων' : 'χωρίς αρίθμηση σελίδων');
  return out;
}

// Σύντομη περιγραφή ολόκληρης της μορφοποίησης (για τον έλεγχο κάλυψης των οδηγιών)
function summary(f) {
  const x = normalize(f);
  return `γραμματοσειρά ${x.font}, μέγεθος ${x.size} pt, διάστιχο ${String(x.lineSpacing).replace('.', ',')}, ${ALIGN_EL[x.align]}, περιθώρια άνω ${x.marginTop} / κάτω ${x.marginBottom} / αριστερά ${x.marginLeft} / δεξιά ${x.marginRight} εκ., ${x.pageNumbers ? 'με' : 'χωρίς'} αρίθμηση σελίδων`;
}

module.exports = { FONTS, DEFAULT_FORMAT, normalize, wordsPerPage, parseLocal, describe, summary };
