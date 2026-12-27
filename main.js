const { powerSaveBlocker, app, BrowserWindow, ipcMain, shell, safeStorage, dialog, nativeImage, Notification } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const pipeline = require('./lib/pipeline');
const { searchAll, download } = require('./lib/images');
const { exportBibliography } = require('./lib/bibexport');
const { buildDocx } = require('./lib/docxBuilder');
const { buildPptx } = require('./lib/pptxBuilder');
const { gemini } = require('./lib/gemini');
const { extractText } = require('./lib/extract');
const { buildSpeech } = require('./lib/speechBuilder');
const { safeName, collectChecks, processCitations } = require('./lib/common');
const { localChecks, cleanText } = require('./lib/checks');
const { DEFAULT_FORMAT, FONTS } = require('./lib/format');
const { PALETTES, COVERS } = require('./lib/theme');

let win;
const userFile = (n) => path.join(app.getPath('userData'), n);

function loadSettings() {
  try {
    const s = JSON.parse(fs.readFileSync(userFile('settings.json'), 'utf8'));
    if (s.keyEnc && safeStorage.isEncryptionAvailable()) {
      s.apiKey = safeStorage.decryptString(Buffer.from(s.keyEnc, 'base64'));
    }
    return s;
  } catch { return { model: 'auto', profile: {}, level: 'ΣΑΕΚ' }; }
}
function saveSettings(s) {
  const out = { ...s };
  if (out.apiKey && safeStorage.isEncryptionAvailable()) {
    out.keyEnc = safeStorage.encryptString(out.apiKey).toString('base64');
    delete out.apiKey;
  }
  fs.writeFileSync(userFile('settings.json'), JSON.stringify(out, null, 2));
}

const progress = (msg) => win && win.webContents.send('progress', msg);
// Όσο τρέχει εργασία, ο υπολογιστής δεν μπαίνει σε αδράνεια (κλείσιμο καπακιού ή σβήσιμο τον σταματά)
let psb = null, psbCount = 0;
function keepAwake(on) {
  psbCount = Math.max(0, psbCount + (on ? 1 : -1));
  if (psbCount > 0 && psb === null) psb = powerSaveBlocker.start('prevent-app-suspension');
  if (psbCount === 0 && psb !== null) { powerSaveBlocker.stop(psb); psb = null; }
}
ipcMain.handle('awake', (e, on) => { keepAwake(!!on); return { ok: true, data: true }; });
const wrap = (fn) => async (_e, payload) => {
  try { return { ok: true, data: await fn(payload || {}) }; }
  catch (err) {
    if (err && (err.code === 'EBUSY' || err.code === 'EPERM')) return { ok: false, error: 'Το αρχείο είναι ανοιχτό σε Word ή PowerPoint. Κλείσ’ το και ξαναπάτησε το κουμπί.' };
    return { ok: false, error: err.message || String(err) };
  }
};


// Αυτόματη ενημέρωση από τα GitHub Releases
let updater = null;
function getUpdater() {
  if (updater) return updater;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('download-progress', (p) => win && win.webContents.send('update', { type: 'progress', percent: Math.round(p.percent || 0) }));
  autoUpdater.on('update-downloaded', () => win && win.webContents.send('update', { type: 'ready' }));
  autoUpdater.on('error', (e) => win && win.webContents.send('update', { type: 'error', message: String(e && e.message || e).slice(0, 300) }));
  updater = autoUpdater; return updater;
}
ipcMain.handle('update:check', wrap(async () => {
  if (!app.isPackaged) return { dev: true, current: app.getVersion() };
  const r = await getUpdater().checkForUpdates();
  const latest = r && r.updateInfo && r.updateInfo.version;
  return { current: app.getVersion(), latest, available: !!(r && r.isUpdateAvailable) };
}));
ipcMain.handle('update:download', wrap(async () => { await getUpdater().downloadUpdate(); return true; }));
ipcMain.handle('update:install', wrap(async () => { setImmediate(() => getUpdater().quitAndInstall(false, true)); return true; }));

// Δείγμα αποτελεσμάτων για βελτιώσεις: ένα αρχείο κειμένου, χωρίς κλειδί API, όνομα ή σχολή
ipcMain.handle('feedback:make', wrap((p) => {
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
  const dir = path.join(app.getPath('desktop'), 'Δείγμα για βελτιώσεις');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `Δείγμα ${stamp}.txt`);
  const j = p.job || {};
  const L = [];
  L.push(`ΔΕΙΓΜΑ ΓΙΑ ΒΕΛΤΙΩΣΕΙΣ — Βοηθός Εργασιών ${app.getVersion()} (${process.platform} ${process.arch})`, `Ημερομηνία: ${d.toLocaleString('el-GR')}`, '');
  L.push(`Βαθμολογία χρήστη: ${p.rating ? p.rating + '/5' : '(δεν δόθηκε)'}`, `Σχόλιο: ${p.comment || '(κανένα)'}`, '');
  L.push('--- ΣΤΟΙΧΕΙΑ ΕΡΓΑΣΙΑΣ ---', `Θέμα: ${j.topic || ''}`, `Τίτλος: ${j.title || ''}`, `Μάθημα: ${j.course || ''} | Ειδικότητα: ${j.specialty || ''}`,
    `Σελίδες: ${j.pages || ''} | Διαφάνειες: ${j.slideCount || ''} | Λεπτά παρουσίασης: ${j.minutes || ''}`, `Χρόνος εργασίας (λεπτά): ${j.workMin || ''} | Κύκλοι διόρθωσης: ${j.rounds || 0}`, `Οδηγίες εκπαιδευτή: ${j.instructions || ''}`, '');
  L.push('--- ΠΗΓΕΣ ---');
  (j.sources || []).forEach((s, i) => L.push(`[${i + 1}] (${s.kind}${s.use ? '' : ', δεν χρησιμοποιήθηκε'}) ${s.title || ''} — ${s.uri || ''}`));
  L.push('', '--- ΣΗΜΕΙΑ ΠΡΟΣ ΕΠΑΛΗΘΕΥΣΗ ---');
  (j.checks || []).forEach((c) => L.push(`- ${c.section}: ${c.note}`));
  L.push('', '--- ΠΕΡΙΓΡΑΜΜΑ ---');
  (j.sections || []).forEach((s, i) => L.push(`${i + 1}. ${s.heading}`));
  L.push('', '--- ΙΣΤΟΡΙΚΟ ΕΝΕΡΓΕΙΩΝ ---', ...(p.log || []));
  if (p.includeText) { L.push('', '--- ΚΕΙΜΕΝΟ ΕΡΓΑΣΙΑΣ ---'); (j.sections || []).forEach((s, i) => L.push('', `## ${i + 1}. ${s.heading}`, s.text || '')); }
  fs.writeFileSync(file, L.join('\n'), 'utf8');
  shell.showItemInFolder(file);
  return { file, dir };
}));

ipcMain.handle('export:make', wrap((p) => {
  const d = new Date(), pad = (n) => String(n).padStart(2, '0');
  const dir = path.join(app.getPath('desktop'), 'Εξαγωγές για βελτίωση'); fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `Εξαγωγή ${safeName(String(p.name || 'εργασία')).slice(0, 50)} ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}${pad(d.getMinutes())}.md`);
  fs.writeFileSync(file, `Έκδοση εφαρμογής: ${app.getVersion()} (${process.platform})\n\n` + String(p.text || ''), 'utf8'); shell.showItemInFolder(file); return { file, dir };
}));

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 820, minWidth: 900, minHeight: 640, title: 'Βοηθός Εργασιών',
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

ipcMain.handle('settings:get', wrap(() => { const s = loadSettings(); return { ...s, apiKey: s.apiKey ? '••••' + s.apiKey.slice(-4) : '', hasKey: !!s.apiKey }; }));
ipcMain.handle('settings:set', wrap((p) => {
  const cur = loadSettings();
  const next = { ...cur, ...p };
  if (!p.apiKey || /^•/.test(p.apiKey)) next.apiKey = cur.apiKey;
  saveSettings(next);
  return true;
}));
ipcMain.handle('gemini:test', wrap(async (p) => {
  const s = loadSettings();
  const key = p.apiKey && !/^•/.test(p.apiKey) ? p.apiKey : s.apiKey;
  const r = await gemini({ key, model: s.model, prompt: 'Απάντησε μόνο: ΟΚ', temperature: 0, tier: 'fast' });
  return r.text.trim().slice(0, 20);
}));

ipcMain.handle('research', wrap((job) => pipeline.research(loadSettings(), job, progress)));
ipcMain.handle('outline', wrap((job) => pipeline.outline(loadSettings(), job, progress)));
ipcMain.handle('section', wrap((p) => pipeline.section(loadSettings(), p.job, p.idx, progress)));
ipcMain.handle('review', wrap(async (job) => {
  progress('Τοπικός έλεγχος: υπερβολές, κλισέ, επαναλήψεις και παραπομπές χωρίς πηγή');
  const local = localChecks(job.sections, (job.sources || []).filter((s) => s.use).length, job.limits, { level: job.repeatLevel, title: job.title, sources: (job.sources || []).filter((s) => s.use) });
  if (!job.localOnly) progress(`Διασταύρωση του κειμένου με ${(job.sources || []).filter((s) => s.use).length} πηγές και τις σημειώσεις έρευνας`);
  let ai = [];
  try { if (!job.localOnly) ai = await pipeline.review(loadSettings(), job, progress); } catch (e) { local.push({ sectionIndex: 0, category: 'ΕΛΕΓΧΟΣ', quote: '', problem: 'Ο αυτόματος έλεγχος AI δεν ολοκληρώθηκε: ' + e.message, fix: 'Ξαναπάτα «Έλεγχος ποιότητας» αργότερα.', source: 'local' }); }
  const sev = { high: 0, med: 1, low: 2 };
  const seen = new Set();
  return [...ai, ...local].filter((x) => { const k = x.sectionIndex + '|' + x.category + '|' + String(x.quote || x.problem).slice(0, 30); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (sev[a.severity] ?? 1) - (sev[b.severity] ?? 1));
}));
ipcMain.handle('cleanup', wrap((sections) => { let changes = 0; const texts = (sections || []).map((s) => { const r = cleanText(s.text || ''); changes += r.changes; return r.text; }); return { texts, changes }; }));
ipcMain.handle('structures', wrap((job) => pipeline.structures(loadSettings(), job, progress)));
ipcMain.handle('fillSection', wrap((p) => pipeline.fillSection(loadSettings(), p.job, p.heading, progress)));
ipcMain.handle('nextSuggestions', wrap((job) => pipeline.nextSuggestions(loadSettings(), job, progress)));
ipcMain.handle('rewrite', wrap((p) => pipeline.rewrite(loadSettings(), p.job, p.idx, p.text, p.mode, progress)));
ipcMain.handle('speech', wrap((job) => pipeline.speech(loadSettings(), job, progress)));
ipcMain.handle('coverage', wrap((job) => pipeline.coverage(loadSettings(), job, progress)));
ipcMain.handle('format:defaults', wrap(() => ({ defaults: DEFAULT_FORMAT, fonts: FONTS, palettes: PALETTES, covers: COVERS })));
ipcMain.handle('format:fromInstructions', wrap((job) => pipeline.formatFromInstructions(loadSettings(), job, progress)));
ipcMain.handle('chat:send', wrap((p) => { if (!loadSettings().apiKey) throw new Error('Πρώτα βάλε το κλειδί Gemini (κουμπί «Οδηγός»).'); return pipeline.chat(loadSettings(), p); }));
ipcMain.handle('grade:estimate', wrap((job) => pipeline.grade(loadSettings(), job, progress)));
ipcMain.handle('text:continue', wrap((p) => pipeline.continueText(loadSettings(), p.job, p.idx, p.text, progress)));
ipcMain.handle('source:find', wrap((p) => pipeline.findSource(loadSettings(), p, progress)));
ipcMain.handle('fixSection', wrap((p) => pipeline.fixSection(loadSettings(), p.job, p.idx, p.fixes, progress)));
ipcMain.handle('slides', wrap((job) => pipeline.slides(loadSettings(), job, progress)));
ipcMain.handle('styleCard', wrap(async (p) => {
  const s = loadSettings();
  const card = await pipeline.styleCard(s, p.sample, p.level, progress);
  saveSettings({ ...s, styleCard: card, styleSample: p.sample, level: p.level });
  return card;
}));
ipcMain.handle('images:search', wrap((p) => searchAll(p.queries || [p.query])));

async function svgToPng(svg) {
  const bw = new BrowserWindow({ show: false, width: 1000, height: 560, useContentSize: true, webPreferences: { offscreen: true, javascript: false } });
  try {
    await bw.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(`<html><body style="margin:0;background:#fff;overflow:hidden">${svg}</body></html>`));
    await new Promise((r) => setTimeout(r, 400));
    const img = await bw.webContents.capturePage({ x: 0, y: 0, width: 1000, height: 560 });
    return img.toPNG();
  } finally { bw.destroy(); }
}
ipcMain.handle('diagram', wrap(async (p) => {
  const svg = await pipeline.diagram(loadSettings(), p.job, p.idx, progress);
  const png = await svgToPng(svg);
  if (!png || png.length < 2000) throw new Error('Δεν μπόρεσε να σχεδιαστεί το διάγραμμα. Δοκίμασε ξανά.');
  return { id: 'ai-' + p.idx + '-' + Date.now(), kind: 'diagram', dataUrl: 'data:image/png;base64,' + png.toString('base64'), w: 1000, h: 560, mime: 'image/png',
    title: 'Σχεδιάγραμμα', author: 'Βοηθός Εργασιών (δημιουργία συγγραφέα)', license: 'Δική σου εργασία' };
}));

// Βιβλιοθήκη εργασιών: κάθε εργασία αποθηκεύεται χωριστά (userData/works/<id>.json)
const worksDir = () => { const d = userFile('works'); fs.mkdirSync(d, { recursive: true }); return d; };
const workFile = (id) => path.join(worksDir(), String(id).replace(/[^\w-]/g, '') + '.json');
function workMeta(id, st) {
  const secs = (st && st.sections) || [];
  return { id, title: (st && (st.title || st.topic)) || 'Εργασία χωρίς τίτλο', topic: (st && st.topic) || '', course: (st && st.course) || '', step: (st && st.step) || 0, maxStep: (st && st.maxStep) || 0,
    words: pipeline.countWords(secs), sections: secs.length, sources: ((st && st.sources) || []).filter((s) => s.use).length, built: !!(st && st.result), basedOn: (st && st.basedOn) || '', updatedAt: Date.now() };
}
function migrateDraft() {
  try {
    const f = userFile('draft.json'); if (!fs.existsSync(f)) return;
    const st = JSON.parse(fs.readFileSync(f, 'utf8')); fs.unlinkSync(f);
    if (st && (st.topic || st.title)) { const id = 'w' + Date.now().toString(36); st.workId = id; fs.writeFileSync(workFile(id), JSON.stringify({ meta: workMeta(id, st), state: st })); }
  } catch {}
}
ipcMain.handle('works:list', wrap(() => {
  migrateDraft();
  return fs.readdirSync(worksDir()).filter((f) => f.endsWith('.json')).map((f) => { try { return JSON.parse(fs.readFileSync(path.join(worksDir(), f), 'utf8')).meta; } catch { return null; } }).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
}));
ipcMain.handle('works:save', wrap((p) => { if (!p || !p.id) return null; const meta = workMeta(p.id, p.state); fs.writeFileSync(workFile(p.id), JSON.stringify({ meta, state: p.state })); return meta; }));
ipcMain.handle('works:load', wrap((id) => JSON.parse(fs.readFileSync(workFile(id), 'utf8')).state));
ipcMain.handle('works:rename', wrap((p) => { const f = JSON.parse(fs.readFileSync(workFile(p.id), 'utf8')); f.state.title = String(p.title || '').trim().slice(0, 150) || f.state.title; f.meta = { ...workMeta(p.id, f.state), updatedAt: f.meta.updatedAt }; fs.writeFileSync(workFile(p.id), JSON.stringify(f)); return true; }));
ipcMain.handle('works:delete', wrap((id) => { try { fs.unlinkSync(workFile(id)); } catch {} return true; }));
ipcMain.handle('works:duplicate', wrap((p) => {
  const st = JSON.parse(fs.readFileSync(workFile(p.id), 'utf8')).state; const id = 'w' + Date.now().toString(36);
  st.workId = id; st.basedOn = p.id; st.title = p.title || ((st.title || st.topic) + ' (βελτίωση)'); st.result = null; st.step = 3; st.maxStep = Math.max(st.maxStep || 0, 3);
  fs.writeFileSync(workFile(id), JSON.stringify({ meta: workMeta(id, st), state: st })); return id;
}));
ipcMain.handle('brief:extract', wrap((job) => pipeline.parseBrief(loadSettings(), job, progress)));
ipcMain.handle('draft:save', wrap((p) => { fs.writeFileSync(userFile('draft.json'), JSON.stringify(p)); return true; }));
ipcMain.handle('draft:load', wrap(() => { try { return JSON.parse(fs.readFileSync(userFile('draft.json'), 'utf8')); } catch { return null; } }));
ipcMain.handle('draft:clear', wrap(() => { try { fs.unlinkSync(userFile('draft.json')); } catch {} return true; }));

const ROOT = () => path.join(app.getPath('documents'), 'Εργασίες ΣΑΕΚ');

// Βραδινή ουρά: η κατάσταση σώζεται σε αρχείο ώστε να συνεχίσει αν κλείσει η εφαρμογή
ipcMain.handle('batch:save', wrap((q) => { fs.writeFileSync(userFile('batch.json'), JSON.stringify(q)); return true; }));
ipcMain.handle('batch:load', wrap(() => { try { return JSON.parse(fs.readFileSync(userFile('batch.json'), 'utf8')); } catch { return null; } }));
ipcMain.handle('batch:clear', wrap(() => { try { fs.unlinkSync(userFile('batch.json')); } catch {} return true; }));
ipcMain.handle('batch:report', wrap((p) => {
  fs.mkdirSync(ROOT(), { recursive: true });
  const f = path.join(ROOT(), 'Αναφορά βραδινής ουράς ' + new Date().toISOString().slice(0, 10) + '.md');
  fs.writeFileSync(f, String(p.text || ''), 'utf8'); return f;
}));

function readLogo() {
  const s = loadSettings();
  if (!s.logoFile) return null;
  const f = userFile(s.logoFile);
  if (!fs.existsSync(f)) return null;
  const img = nativeImage.createFromPath(f);
  const sz = img.getSize();
  const ext = path.extname(f).toLowerCase();
  return { buffer: fs.readFileSync(f), w: sz.width || 300, h: sz.height || 150, mime: ext === '.png' ? 'image/png' : 'image/jpeg', type: ext === '.png' ? 'png' : 'jpg' };
}

ipcMain.handle('notes:pick', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Διάλεξε σημειώσεις μαθήματος', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Σημειώσεις', extensions: ['pdf', 'docx', 'pptx', 'txt', 'md'] }] });
  if (r.canceled) return [];
  const out = [];
  for (const f of r.filePaths) {
    try {
      const text = (await extractText(f)).replace(/\n{3,}/g, '\n\n').trim();
      out.push({ name: path.basename(f), text, chars: text.length, use: true, error: text.length < 50 ? 'Δεν βρέθηκε κείμενο (ίσως σκαναρισμένο PDF).' : '' });
    } catch (e) { out.push({ name: path.basename(f), text: '', chars: 0, use: false, error: e.message }); }
  }
  return out;
}));
ipcMain.handle('image:pick', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Διάλεξε φωτογραφία από τον υπολογιστή', properties: ['openFile'],
    filters: [{ name: 'Φωτογραφίες', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'heic'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = r.filePaths[0];
  let img = nativeImage.createFromPath(f);
  if (img.isEmpty()) throw new Error('Δεν μπόρεσα να ανοίξω αυτή τη φωτογραφία. Δοκίμασε JPG ή PNG.');
  let { width, height } = img.getSize();
  const MAX = 1600;
  if (Math.max(width, height) > MAX) {
    const k = MAX / Math.max(width, height);
    img = img.resize({ width: Math.round(width * k), height: Math.round(height * k), quality: 'best' });
    ({ width, height } = img.getSize());
  }
  const isPng = path.extname(f).toLowerCase() === '.png';
  const buf = isPng ? img.toPNG() : img.toJPEG(88);
  const mime = isPng ? 'image/png' : 'image/jpeg';
  return { id: 'own-' + Date.now(), kind: 'own', dataUrl: `data:${mime};base64,` + buf.toString('base64'), w: width, h: height, mime,
    title: path.basename(f, path.extname(f)), author: 'Συγγραφέας', license: 'Δική σου φωτογραφία', src: 'Προσωπικό αρχείο' };
}));
ipcMain.handle('doc:open', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Άνοιξε έτοιμο έγγραφο', properties: ['openFile'], filters: [{ name: 'Έγγραφα', extensions: ['docx', 'pdf', 'txt', 'md', 'pptx'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const f = r.filePaths[0];
  const text = (await extractText(f)).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < 30) throw new Error('Δεν βρέθηκε κείμενο στο αρχείο (ίσως είναι σκαναρισμένο PDF).');
  return { name: path.basename(f), text };
}));
ipcMain.handle('logo:pick', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Διάλεξε το λογότυπο της σχολής', properties: ['openFile'],
    filters: [{ name: 'Εικόνες', extensions: ['png', 'jpg', 'jpeg'] }] });
  if (r.canceled || !r.filePaths[0]) return null;
  const ext = path.extname(r.filePaths[0]).toLowerCase().replace('jpeg', 'jpg');
  const file = 'logo' + ext;
  ['logo.png', 'logo.jpg'].forEach((n) => { try { fs.unlinkSync(userFile(n)); } catch {} });
  fs.copyFileSync(r.filePaths[0], userFile(file));
  saveSettings({ ...loadSettings(), logoFile: file });
  return true;
}));
ipcMain.handle('logo:get', wrap(() => {
  const l = readLogo();
  return l ? `data:${l.mime};base64,${l.buffer.toString('base64')}` : null;
}));

ipcMain.handle('projects:list', wrap(() => {
  const out = [];
  const root = ROOT();
  if (!fs.existsSync(root)) return out;
  for (const c of fs.readdirSync(root)) {
    const cd = path.join(root, c);
    if (!fs.statSync(cd).isDirectory()) continue;
    for (const j of fs.readdirSync(cd)) {
      const f = path.join(cd, j, 'project.json');
      if (fs.existsSync(f)) out.push({ folder: path.join(cd, j), course: c, name: j, mtime: fs.statSync(f).mtimeMs });
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime).slice(0, 30);
}));
ipcMain.handle('projects:load', wrap((p) => JSON.parse(fs.readFileSync(path.join(p.folder, 'project.json'), 'utf8'))));

function wordToPdf(docx, pdf) {
  return new Promise((res) => {
    if (process.platform !== 'win32') return res(false);
    const q = (s) => s.replace(/'/g, "''");
    const ps = `$w=New-Object -ComObject Word.Application;$w.Visible=$false;try{$d=$w.Documents.Open('${q(docx)}');$d.SaveAs([ref]'${q(pdf)}',[ref]17);$d.Close($false)}finally{$w.Quit()}`;
    execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 120000, windowsHide: true }, (e) => res(!e && fs.existsSync(pdf)));
  });
}
ipcMain.handle('build', wrap(async (job) => {
  const date = new Date().toLocaleDateString('el-GR');
  const logo = readLogo();
  if (!logo) throw new Error('Λείπει το λογότυπο της σχολής. Πήγαινε στο βήμα 1 και διάλεξέ το.');
  const course = safeName(job.profile.course || 'Γενικά');
  const stamp = new Date().toISOString().slice(0, 10);
  const folder = job.folder && fs.existsSync(job.folder) ? job.folder
    : path.join(ROOT(), course, `${stamp} ${safeName(job.title)}`);
  fs.mkdirSync(path.join(folder, 'Φωτογραφίες'), { recursive: true });

  const images = [];
  for (let i = 0; i < job.sections.length; i++) {
    const c = job.chosenImages && job.chosenImages[i];
    if (!c) { images.push(null); continue; }
    progress(`Κατεβάζω φωτογραφία ${i + 1}…`);
    try {
      const buffer = c.dataUrl ? Buffer.from(c.dataUrl.split(',')[1], 'base64') : await download(c.thumb);
      const ext = c.mime === 'image/png' ? 'png' : 'jpg';
      fs.writeFileSync(path.join(folder, 'Φωτογραφίες', `${String(i + 1).padStart(2, '0')} ${safeName(c.title).slice(0, 40)}.${ext}`), buffer);
      images.push({ ...c, buffer, caption: job.sections[i].heading });
    } catch { images.push(null); }
  }
  const cit = processCitations(job.sections, (job.sources || []).filter((x) => x.use));
  const sources = cit.sources;
  progress(`Έλεγχος παραπομπών: κρατώ ${sources.length} πηγές που αναφέρονται στο κείμενο` + (cit.stats.removedInvalid ? `, αφαίρεσα ${cit.stats.removedInvalid} άκυρες παραπομπές` : ''));
  const courseFiles = (job.courseNotes || []).filter((n) => n.use && n.chars > 0).map((n) => n.name);
  let glossary = [];
  if (job.wantGlossary && job.wantWord) { try { glossary = await pipeline.glossary(loadSettings(), { sections: cit.sections }, progress); } catch {} }
  const data = { glossary, title: job.title, profile: job.profile, sections: cit.sections, sources, images, date, slides: job.slides, logo, courseFiles, format: job.format };
  const files = [];
  const base = safeName(job.title);
  let bib = null;
  if (sources.some((s) => s.kind === 'scholar')) progress('Φτιάχνω φάκελο βιβλιογραφίας (BibTeX, περιλήψεις, PDF ελεύθερης πρόσβασης)');
  try { bib = await exportBibliography(folder, sources); } catch {}
  let pdfOk = null;
  if (job.wantWord) {
    progress('Φτιάχνω το Word…'); const dp = path.join(folder, 'Εργασία - ' + base + '.docx'); files.push(await buildDocx(data, dp));
    if (job.wantPdf) { progress('Μετατροπή του Word σε PDF…'); pdfOk = await wordToPdf(dp, dp.replace(/\.docx$/, '.pdf')); if (pdfOk) files.push(dp.replace(/\.docx$/, '.pdf')); }
  }
  const sp = job.speech && job.slides && job.slides.length === (job.speech.scripts || []).length ? job.speech : null;
  const pslides = sp ? job.slides.map((s, i) => ({ ...s, notes: sp.scripts[i] || s.notes })) : job.slides;
  data.slides = pslides;
  if (job.wantPpt && sp) { progress('Φτιάχνω τις σημειώσεις παρουσίασης…'); files.push(await buildSpeech({ title: job.title, profile: job.profile, slides: job.slides, speech: sp }, path.join(folder, 'Σημειώσεις παρουσίασης - ' + base + '.docx'))); }
  if (job.wantPpt && job.slides && job.slides.length) { progress('Φτιάχνω το PowerPoint…'); files.push(await buildPptx(data, path.join(folder, 'Παρουσίαση - ' + base + '.pptx'))); }
  fs.writeFileSync(path.join(folder, 'Πηγές.txt'), (courseFiles.length ? 'Σημειώσεις μαθήματος: ' + courseFiles.join(', ') + '\n' : '') + sources.map((x, i) => `[${i + 1}] ${x.title} ${x.uri}`).join('\n') + '\n', 'utf8');
  const state = { ...(job.state || {}), folder, result: null };
  fs.writeFileSync(path.join(folder, 'project.json'), JSON.stringify(state));
  let backup = null;
  try {
    const bd = loadSettings().backupDir;
    if (bd && fs.existsSync(bd)) { progress('Αντίγραφο ασφαλείας στον φάκελο που διάλεξες'); backup = path.join(bd, course, path.basename(folder)); fs.cpSync(folder, backup, { recursive: true, force: true }); }
  } catch { backup = null; }
  return { folder, files, checks: collectChecks(cit.sections), cite: cit.stats, nSources: sources.length, bib, pdf: pdfOk, backup, kinds: { scholar: sources.filter((s) => s.kind === 'scholar').length, web: sources.filter((s) => s.kind !== 'scholar').length }, glossary: glossary.length };
}));
ipcMain.handle('open:file', wrap((p) => { shell.openPath(p.file); return true; }));
ipcMain.handle('notify', wrap((p) => { try { if (Notification.isSupported()) new Notification({ title: p.title, body: p.body }).show(); if (win && !win.isFocused()) win.flashFrame(true); } catch {} return true; }));
ipcMain.handle('app:info', wrap(() => ({ version: app.getVersion(), platform: process.platform + ' ' + process.arch, electron: process.versions.electron })));
ipcMain.handle('backup:pick', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Διάλεξε φάκελο για αντίγραφο ασφαλείας (π.χ. OneDrive)', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  saveSettings({ ...loadSettings(), backupDir: r.filePaths[0] }); return r.filePaths[0];
}));
ipcMain.handle('open:folder', wrap((p) => { shell.openPath(p.folder); return true; }));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
