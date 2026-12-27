'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STEPS = ['Θέμα', 'Έρευνα', 'Περίγραμμα', 'Κείμενο', 'Φωτογραφίες', 'Αρχεία'];

const freshState = () => ({
  repeatLevel: 'normal', polishMode: 'balanced', step: 0, topic: '', instructions: '', myNotes: '', pages: 8, slideCount: 8, minutes: 10, speech: null, wantWord: true, wantPpt: true, wantPdf: false, wantGlossary: true, workMs: 0, rounds: 0, todo: {}, coverage: null, format: null, formatFor: '', formatFound: [], limits: {},
  notes: '', courseNotes: [], review: null, sources: [], title: '', sections: [], slides: [], chosenImages: {}, result: null, workId: '', course: '', basedOn: '', simAck: '', briefTopics: [], briefSummary: [], chat: [], grade: null, gradeHist: [], history: []
});
let S = freshState();
let settings = { profile: {} };
let busy = false;

const view = $('#view');
const status = (m) => { $('#status').textContent = m; };
// Ζωντανή ροή ενεργειών: κάθε πραγματικό στάδιο που εκτελείται εμφανίζεται με ώρα
let lastEv = 0; const feed = []; let feedOpen = false, feedT0 = 0, feedTimer = null, lastMsg = '';
const hms = (d) => d.toTimeString().slice(0, 8);
function renderFeed() {
  const box = $('#activity'); if (!box) return;
  const show = feedOpen && feed.length;
  box.classList.toggle('hidden', !show);
  $('#aList').innerHTML = feed.slice(-7).map((f, i, arr) => `<div class="${i === arr.length - 1 && busy ? 'cur' : ''}"><span class="t">${f.t}</span>${i === arr.length - 1 && busy ? '…' : '✓'} ${esc(f.m)}</div>`).join('');
  box.scrollTop = box.scrollHeight;
}
function log(m) {
  if (!m) return; status(m); lastEv = Date.now();
  if (m !== lastMsg) { feed.push({ t: hms(new Date()), m }); if (feed.length > 60) feed.shift(); lastMsg = m; }
  renderFeed();
}
function feedStart() { feed.length = 0; lastMsg = ''; feedT0 = Date.now(); clearInterval(feedTimer); feedTimer = setInterval(() => { const s = Math.round((Date.now() - feedT0) / 1000); const el = $('#aTime'); if (el) el.textContent = `Χρόνος εργασίας: ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000); }
window.api.onProgress(log);
document.addEventListener('DOMContentLoaded', () => {});
$('#aToggle').onclick = () => { feedOpen = !feedOpen; $('#aToggle').textContent = feedOpen ? 'Κλείσιμο' : 'Λεπτομέρειες'; renderFeed(); };

// Αστεία μηνύματα αναμονής: εμφανίζονται μόνο όσο τρέχει κάποια λειτουργία
const FUNNY = ['Ζεσταίνω τον εγκέφαλο… δεν είναι γρήγορο πράγμα.', 'Ρωτάω πολύ έξυπνους ανθρώπους στο διαδίκτυο (και λίγο και τους άλλους).', 'Φτιάχνω καφέ για το Gemini, γιατί αλλιώς δεν δουλεύει.', 'Ξεφυλλίζω βιβλία χωρίς να τα βρωμίσω.', 'Ψάχνω την καλύτερη λέξη. Βρήκα τρεις και μαλώνουν.', 'Διαβάζω γρήγορα… μην πεις στον καθηγητή ότι τα διάβασα όλα σε δευτερόλεπτα.', 'Στρώνω τις παραγράφους να μην τσαλακωθούν.', 'Μετράω τις λέξεις, δύο φορές για σιγουριά.', 'Βάζω τις τελείες στη θέση τους, μία μία.', 'Κυνηγάω παραπομπές. Κάποιες κρύβονται καλά.', 'Αν βαριέσαι, πήγαινε φτιάξε έναν καφέ. Εδώ είμαι.', 'Κάνω στοίχιση… και στο μυαλό μου, και στο κείμενο.', 'Ο τονισμός είναι δύσκολη υπόθεση. Βάζω και τους τόνους.', 'Σκέφτομαι σαν φοιτητής την παραμονή της προθεσμίας (αλλά πιο ήρεμα).', 'Αναζητώ πηγές που δεν είναι από τον θείο του φίλου μου.', 'Πλένω τις γραμματοσειρές να είναι καθαρές.', 'Μετράω ανάποδα από το 10… κάπου έχω χάσει τον αριθμό.', 'Μιλάω με τους υπολογιστές. Είναι λίγο ντροπαλοί σήμερα.', 'Γυαλίζω τα συμπεράσματα να λάμπουν.', 'Ελέγχω ότι δεν έγραψα «νομίζω» πουθενά. Νομίζω.', 'Λίγη υπομονή: οι καλές εργασίες δεν γίνονται με το πάτημα ενός κουμπιού… καλά, σχεδόν.', 'Ταχτοποιώ τα περιθώρια: δεξιά, αριστερά, και λίγο στη μέση.', 'Ρίχνω μια ματιά στις οδηγίες του καθηγητή. Είναι σοβαρός τύπος.', 'Βάζω τα κείμενα σε σειρά, όπως τα παιδιά στην ουρά του κυλικείου.'];
let funTimer = null, funIdx = Math.floor(Math.random() * FUNNY.length);
function funStart() { const el = $('#funny'); const next = () => { funIdx = (funIdx + 1 + Math.floor(Math.random() * 3)) % FUNNY.length; if (el) el.textContent = FUNNY[funIdx]; }; next(); clearInterval(funTimer); funTimer = setInterval(next, 6000); }
function funStop() { clearInterval(funTimer); const el = $('#funny'); if (el) el.textContent = ''; }

// Ζωντανή εικόνα: τι δουλεύει η εφαρμογή αυτή τη στιγμή (εμφανίζεται στην προεπισκόπηση)
const LIVE = new Map(); let liveSeq = 0, pvFollow = false;
const LIVE_SEC = { section: '✍️ Γράφω', fixSection: '🔧 Διορθώνω', rewrite: '✍️ Ξαναγράφω', 'text:continue': '✍️ Συνεχίζω', fillSection: '✍️ Γράφω' };
const LIVE_ALL = { research: '🔎 Ψάχνω πηγές', outline: '🧩 Φτιάχνω το περίγραμμα', review: '🔍 Ελέγχω όλο το κείμενο', slides: '🖼 Φτιάχνω τις διαφάνειες', speech: '🎤 Γράφω την παρουσίαση', build: '📦 Φτιάχνω τα αρχεία', coverage: '📋 Ελέγχω την κάλυψη', 'grade:estimate': '🎓 Εκτιμώ τον βαθμό', 'format:fromInstructions': '🎨 Διαβάζω τη μορφοποίηση', 'source:find': '📚 Βρίσκω πηγή', 'images:search': '🖼 Ψάχνω φωτογραφίες', diagram: '📈 Φτιάχνω σχεδιάγραμμα' };
function liveStart(name, pl) {
  const sec = LIVE_SEC[name]; const label = sec || LIVE_ALL[name]; if (!label) return 0;
  const k = ++liveSeq; const idx = sec && pl && Number.isInteger(+pl.idx) ? +pl.idx : null;
  LIVE.set(k, { label, idx }); if (idx !== null) pvFollow = true; if (typeof pvSchedule === 'function') pvSchedule(); return k;
}
function liveEnd(k) { if (k) { LIVE.delete(k); if (typeof pvSchedule === 'function') pvSchedule(); } }

let depth = 0, tOuter = 0;
async function call(name, payload, msg) {
  window.api.call('awake', true);
  if (depth === 0) {
    tOuter = Date.now();
    if (!busy && (!feed.length || Date.now() - lastEv > 60000)) feedStart();
    busy = true; $('#spinner').classList.remove('hidden'); document.body.classList.add('busy'); funStart(); { const t = $('#aTime'); if (t) t.textContent = ''; }
    document.querySelectorAll('button:not(#aToggle):not(.chatx):not(.pgstop)').forEach((b) => { b.dataset.was = b.disabled ? '1' : ''; b.disabled = true; });
  }
  depth++;
  if (msg) log(msg);
  const lk = liveStart(name, payload);
  try {
    const r = await window.api.call(name, payload);
    if (!r.ok) throw new Error(r.error);
    return r.data;
  } finally {
    liveEnd(lk); window.api.call('awake', false); depth--;
    if (depth === 0) {
      S.workMs = (S.workMs || 0) + (Date.now() - tOuter); busy = false; $('#spinner').classList.add('hidden'); document.body.classList.remove('busy'); funStop(); status('Έτοιμο, μπορείς να συνεχίσεις'); document.title = 'Βοηθός Εργασιών';
      document.querySelectorAll('button:not(#aToggle):not(.chatx)').forEach((b) => { b.disabled = b.dataset.was === '1'; });
    }
    renderFeed();
  }
}
// Τρέχει εργασίες παράλληλα (έως n μαζί). Σταματά στο πρώτο σφάλμα.
async function parallel(items, n, fn) {
  let k = 0, failed = null;
  const worker = async () => { while (k < items.length && !failed) { const it = items[k++]; try { await fn(it); } catch (e) { failed = failed || e; } } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  if (failed) throw failed;
}
const PAR = 3;
function friendly(msg) {
  const m = String(msg || '');
  if (/fetch failed|ENOTFOUND|ECONNRESET|ETIMEDOUT|network|ERR_INTERNET/i.test(m)) return 'Δεν υπάρχει σύνδεση με το ίντερνετ ή διακόπηκε. Έλεγξε το δίκτυο και πάτα «Δοκίμασε ξανά».';
  if (/API key|API_KEY|401|403|invalid.*key|Λάθος κλειδί/i.test(m)) return 'Το κλειδί Gemini δεν γίνεται δεκτό. Άνοιξε τις Ρυθμίσεις και ξαναβάλε το κλειδί (Δοκιμή κλειδιού).';
  if (/429|quota|απασχολημ|RESOURCE_EXHAUSTED|overload/i.test(m)) return 'Το Gemini είναι απασχολημένο ή έφτασες το δωρεάν όριο. Περίμενε 1-2 λεπτά και πάτα «Δοκίμασε ξανά».';
  if (/JSON|Unexpected token/i.test(m)) return 'Το Gemini απάντησε σε ακατάλληλη μορφή. Πάτα «Δοκίμασε ξανά»· συνήθως περνά με δεύτερη προσπάθεια.';
  return m;
}
let lastPrimary = null;
async function reportText(e) {
  const info = (await window.api.call('app:info')).data || {};
  return `Αναφορά προβλήματος — Βοηθός Εργασιών ${info.version || ''} (${info.platform || ''}, Electron ${info.electron || ''})\nΒήμα: ${(S.step || 0) + 1} (${STEPS[S.step] || ''})\nΣφάλμα: ${(e && e.message) || e}\nΠρόσφατες ενέργειες:\n` + feed.slice(-15).map((f) => `${f.t} ${f.m}`).join('\n');
}
function showErr(e) {
  status('Σφάλμα'); const d = document.createElement('div'); d.className = 'err';
  const raw = (e && e.message) || String(e);
  d.innerHTML = `<b>${esc(friendly(raw))}</b>${friendly(raw) !== raw ? `<br><small>${esc(raw)}</small>` : ''}<div class="row" style="margin-top:8px;gap:8px">${lastPrimary ? '<button class="small" id="eRetry" style="flex:0 0 auto">↻ Δοκίμασε ξανά</button>' : ''}<button class="sec small" id="eRep" style="flex:0 0 auto">📋 Αντιγραφή αναφοράς προβλήματος</button></div>`;
  view.prepend(d); view.scrollTop = 0;
  const r = d.querySelector('#eRetry'); if (r) r.onclick = () => { d.remove(); lastPrimary(); };
  d.querySelector('#eRep').onclick = async (ev) => { try { await navigator.clipboard.writeText(await reportText(e)); ev.target.textContent = '✓ Αντιγράφηκε· στείλ’ το μου'; } catch { ev.target.textContent = 'Δεν αντιγράφηκε'; } };
}

let saveT;
function persist() { clearTimeout(saveT); saveT = setTimeout(flush, 400); if (typeof pvSchedule === 'function') pvSchedule(); }
// Κάθε εργασία αποθηκεύεται χωριστά· σώζεται μόνο όταν έχει θέμα ή κείμενο
async function flush() {
  clearTimeout(saveT);
  if (!S.workId || !(String(S.topic || '').trim() || (S.sections || []).length)) return;
  if (!S.course) S.course = (settings.profile || {}).course || '';
  try { await window.api.call('works:save', { id: S.workId, state: S }); } catch {}
}
function newWork() {
  S = freshState(); S.workId = 'w' + Date.now().toString(36); S.course = (settings.profile || {}).course || '';
  if (typeof undoStack !== 'undefined') undoStack.length = 0;
  document.body.classList.remove('lib');
}
async function openWork(id, step) {
  await flush();
  const r = await window.api.call('works:load', id); if (!r.ok) throw new Error(r.error);
  S = { ...freshState(), ...r.data, workId: id }; if (typeof step === 'number') S.step = step;
  if (typeof undoStack !== 'undefined') undoStack.length = 0;
  document.body.classList.remove('lib'); render();
}

const STEP_DESC = ['Γράφεις το θέμα και τις οδηγίες', 'Συγκεντρώνονται πηγές και υλικό', 'Διαλέγεις τις ενότητες της εργασίας', 'Διαβάζεις, διορθώνεις και μορφοποιείς το κείμενο', 'Διαλέγεις φωτογραφίες και σχεδιαγράμματα', 'Φτιάχνονται τα αρχεία Word και PowerPoint'];
function renderStage() {
  const el = $('#segs'); if (!el) return;
  const wl = $('#stageWork'); if (wl) wl.innerHTML = `<span>📄 Εργασία:</span><b>${esc(S.title || S.topic || 'Νέα εργασία (δεν έχει θέμα ακόμα)')}</b>${S.course ? `<span>· ${esc(S.course)}</span>` : ''}${S.basedOn ? '<span>· αντίγραφο για βελτίωση</span>' : ''}`;
  el.innerHTML = STEPS.map((t, i) => `<i class="${i < S.step ? 'd' : i === S.step ? 'c' : ''}" title="${i + 1}. ${t}"></i>`).join('');
  const nx = STEPS[S.step + 1];
  $('#stageInfo').innerHTML = `<b>Βήμα ${S.step + 1} από ${STEPS.length} · ${STEPS[S.step]}</b><span>${STEP_DESC[S.step] || ''}</span>${nx ? `<em>Επόμενο: ${nx}</em>` : '<em>Τελευταίο βήμα</em>'}`;
}
function renderNav() {
  renderStage();
  const mx = Math.max(S.maxStep || 0, S.step);
  $('#steps').innerHTML = STEPS.map((t, i) => `<span class="s ${i === S.step ? 'on' : i < S.step ? 'done' : ''}" ${i <= mx && i !== S.step ? `data-go="${i}" style="cursor:pointer"` : ''}>${i + 1}. ${t}</span>`).join('');
  $('#steps').querySelectorAll('[data-go]').forEach((el) => el.onclick = () => { if (!busy) go(+el.dataset.go); });
}
function go(n) { S.step = n; S.maxStep = Math.max(S.maxStep || 0, n); persist(); render(); }
function render() {
  document.body.classList.remove('lib');
  renderNav(); view.scrollTop = 0;
  [stepTopic, stepResearch, stepOutline, stepText, stepImages, stepFiles][S.step]();
  chatRefresh();
  pvRender();
}
function bar(back, nextLabel, nextFn, nextClass = '') {
  const d = document.createElement('div'); d.className = 'bar';
  d.innerHTML = `<button class="sec" id="bBack" ${back ? '' : 'style="visibility:hidden"'}>← Πίσω</button><button id="bNext" class="${nextClass}">${nextLabel}</button>`;
  view.appendChild(d);
  if (back) $('#bBack').onclick = () => go(S.step - 1);
  $('#bNext').onclick = nextFn; lastPrimary = nextFn;
}
const bind = (id, key, num) => { const el = $('#' + id); el.oninput = () => { S[key] = num ? +el.value : el.type === 'checkbox' ? el.checked : el.value; persist(); }; };

/* ---------- Εμφάνιση Word: εξώφυλλο και χρώματα ---------- */
function coverMini(key, acc) {
  const a = '#' + acc, ln = 'background:#d9d6cc;height:3px;border-radius:2px;margin:3px auto;width:60%';
  if (key === 'modern') return `<div class="pg"><div style="position:absolute;left:10px;top:34px;width:5px;height:20px;background:${a}"></div><div style="position:absolute;left:20px;top:38px;width:55px;height:5px;background:${a};border-radius:2px"></div><div style="${ln};position:absolute;left:20px;top:50px;width:40px;margin:0"></div></div>`;
  if (key === 'band') return `<div class="pg"><div style="position:absolute;left:8px;right:8px;top:30px;height:26px;background:${a};border-radius:2px"></div><div style="position:absolute;left:24px;right:24px;top:41px;height:4px;background:#fff;border-radius:2px;opacity:.9"></div></div>`;
  if (key === 'framed') return `<div class="pg"><div style="position:absolute;left:8px;right:8px;top:30px;height:26px;border:2px solid ${a};border-radius:2px"></div><div style="position:absolute;left:24px;right:24px;top:41px;height:4px;background:${a};border-radius:2px"></div></div>`;
  return `<div class="pg"><div style="position:absolute;left:18px;right:18px;top:38px;height:5px;background:${a};border-radius:2px"></div><div style="position:absolute;left:12px;right:12px;top:48px;height:2px;background:${a}"></div><div style="${ln};position:absolute;left:20%;top:55px;margin:0"></div></div>`;
}
function designCard() {
  const f = getFmt(); const pal = FMT_PAL[f.palette] || FMT_PAL.navy;
  return `<div class="card" id="designCard"><b>🎨 Εμφάνιση του Word: εξώφυλλο και χρώματα</b> ${info('Διαλέγεις πώς θα φαίνεται το εξώφυλλο και ποιο χρώμα θα έχουν οι τίτλοι, οι γραμμές και οι πίνακες του Word. Δεν αλλάζει το χρώμα των γραμμάτων του κειμένου, που μένει μαύρο. Μπορείς να το αλλάξεις και αργότερα, πριν φτιάξεις τα αρχεία.')}
    <div style="margin-top:8px;font-weight:600;font-size:14.5px">Εξώφυλλο</div>
    <div class="dsg">${Object.entries(FMT_COV).map(([k, v]) => `<div class="cv ${f.coverStyle === k ? 'sel' : ''}" data-cv="${k}" title="${esc(v.desc || '')}">${coverMini(k, pal.accent)}${esc(v.name)}</div>`).join('')}</div>
    <div style="font-weight:600;font-size:14.5px">Χρώμα (${esc(pal.name)})</div>
    <div class="dsg"><div class="pal">${Object.entries(FMT_PAL).map(([k, v]) => `<div class="sw ${f.palette === k ? 'sel' : ''}" data-pl="${k}" title="${esc(v.name)}" style="background:#${v.accent}"></div>`).join('')}</div></div>
    <label class="chk"><input type="checkbox" id="dBH" ${f.blackHeadings ? 'checked' : ''}> Μαύροι τίτλοι (χωρίς χρώμα, για πιο αυστηρή εμφάνιση)</label></div>`;
}
function bindDesign() {
  const set = (k, v) => { S.format = { ...getFmt(), [k]: v }; persist(); const c = $('#designCard'); if (c) { c.outerHTML = designCard(); bindDesign(); } };
  view.querySelectorAll('[data-cv]').forEach((e) => e.onclick = () => set('coverStyle', e.dataset.cv));
  view.querySelectorAll('[data-pl]').forEach((e) => e.onclick = () => set('palette', e.dataset.pl));
  const b = $('#dBH'); if (b) b.onchange = () => { S.format = { ...getFmt(), blackHeadings: b.checked }; persist(); };
}

/* ---------- Παρόμοιες εργασίες (να μη γίνεται η ίδια δουλειά δύο φορές) ---------- */
const stem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-zα-ω0-9]+/).filter((w) => w.length > 3).map((w) => w.slice(0, 6));
function similarity(a, b) { const A = new Set(stem(a)), B = new Set(stem(b)); if (A.size < 2 || B.size < 2) return 0; let i = 0; A.forEach((x) => { if (B.has(x)) i++; }); return i >= 2 ? i / Math.min(A.size, B.size) : 0; }
async function similarWorks() {
  if (String(S.topic || '').trim().length < 8) return [];
  const list = (await window.api.call('works:list')).data || [];
  return list.filter((m) => m.id !== S.workId && Math.max(similarity(S.topic, m.topic), similarity(S.topic, m.title)) >= 0.7);
}
async function drawSim() {
  const box = $('#simBox'); if (!box) return;
  const m = S.simAck === S.topic ? [] : await similarWorks();
  box.innerHTML = m.length ? `<div class="sim"><b>⚠ Μοιάζει με εργασία που έχεις ήδη:</b>${m.map((x) => `<div style="margin:6px 0">«${esc(x.title)}» ${workStatus(x)}<br><button class="sec small" data-so="${x.id}">Άνοιγμα</button> <button class="sec small" data-sd="${x.id}">Αντίγραφο για βελτίωση</button></div>`).join('')}<button class="ghost small" id="simGo">Είναι διαφορετική εργασία, συνέχισε</button></div>` : '';
  box.querySelectorAll('[data-so]').forEach((b) => b.onclick = () => openWork(b.dataset.so).catch(showErr));
  box.querySelectorAll('[data-sd]').forEach((b) => b.onclick = async () => { try { await flush(); const r = await window.api.call('works:duplicate', { id: b.dataset.sd }); if (!r.ok) throw new Error(r.error); await openWork(r.data, 3); } catch (e) { showErr(e); } });
  const g = $('#simGo'); if (g) g.onclick = () => { S.simAck = S.topic; persist(); drawSim(); };
}

/* ---------- Αναγνώριση απαιτήσεων από το έγγραφο ή τις οδηγίες του καθηγητή ---------- */
function reqSummary(r) {
  const out = [...(r.found || [])]; const l = r.limits || {};
  if (l.maxWords) out.push(`μέχρι ${l.maxWords.toLocaleString('el-GR')} λέξεις`); if (l.minWords) out.push(`τουλάχιστον ${l.minWords.toLocaleString('el-GR')} λέξεις`);
  if (r.pages) out.push(`περίπου ${r.pages} σελίδες`); if (r.deadline) out.push(`προθεσμία: ${r.deadline}`);
  return out;
}
function applyBrief(r) {
  S.format = { ...getFmt(), ...(r.format || {}) }; S.limits = r.limits || {}; S.formatFound = r.found || []; S.formatFor = String(r.instructions || '').trim();
  if (r.pages) S.pages = r.pages;
  S.briefSummary = reqSummary(r);
}
async function loadBrief() {
  try {
    const d = await window.api.call('doc:open'); if (!d.ok) throw new Error(d.error); if (!d.data) return;
    const r = await call('brief:extract', { text: d.data.text }, 'Διαβάζω το έγγραφο του καθηγητή…');
    S.instructions = r.instructions; applyBrief(r);
    S.briefTopics = r.topics || [];
    if (r.topics && r.topics.length === 1 && !String(S.topic || '').trim()) S.topic = r.topics[0];
    persist(); stepTopic();
    status(r.topics.length > 1 ? `Βρήκα ${r.topics.length} θέματα· διάλεξε ένα.` : 'Διάβασα το έγγραφο: οι οδηγίες και η μορφοποίηση μπήκαν αυτόματα.');
  } catch (e) { showErr(e); }
}
async function readRequirements() {
  const ins = String(S.instructions || '').trim(); if (!ins) return status('Γράψε πρώτα τις οδηγίες του καθηγητή.');
  try { const r = await call('brief:extract', { text: ins }, 'Αναγνωρίζω τις απαιτήσεις από τις οδηγίες…'); applyBrief({ ...r, instructions: ins }); persist(); stepTopic(); status(S.briefSummary.length ? 'Αναγνώρισα: ' + S.briefSummary.join(' · ') : 'Δεν βρήκα ρητές απαιτήσεις μορφοποίησης ή έκτασης.'); } catch (e) { showErr(e); }
}

/* ---------- Βήμα 1: Θέμα ---------- */
function stepTopic() {
  const p = settings.profile || {};
  view.innerHTML = `
  <div class="card"><b>📂 Έχεις ήδη έτοιμο έγγραφο;</b>${info('Αν έχεις γράψει ήδη μια εργασία (σε Word, PDF ή απλό κείμενο), την ανοίγεις εδώ. Το πρόγραμμα την χωρίζει σε ενότητες και μπορείς να την διορθώσεις, να αλλάξεις τη μορφή της (γραμματοσειρά, διάστιχο) ή να την ξαναγράψεις με άλλα λόγια. Δεν θα γραφτεί νέα εργασία.')} <span class="hint">Άνοιξέ το (docx, pdf, txt) για να το επεξεργαστείς, να αλλάξεις τη μορφοποίησή του ή να το διαφοροποιήσεις, χωρίς να γραφτεί εργασία από την αρχή.</span><br><button class="sec" id="openDoc" style="margin-top:8px">Άνοιγμα έτοιμου εγγράφου…</button></div>
  <div class="card"><b>🌙 Έχεις πολλές εργασίες;</b> ${info('Γράφεις όλα τα θέματα μαζί και η εφαρμογή τα κάνει ένα-ένα μόνη της, ακόμα και το βράδυ. Το πρωί βρίσκεις τα αρχεία όλων έτοιμα, μαζί με μια αναφορά.')}<div style="margin-top:6px"><button class="sec" id="batchOpen">🌙 Βραδινή ουρά: πολλά θέματα μαζί</button></div></div>
  <h1>Τι εργασία έχεις να κάνεις;</h1>
  <p class="hint">Γράψε το θέμα και ό,τι σου είπε ο εκπαιδευτής. Όσο πιο αναλυτικά, τόσο καλύτερο το αποτέλεσμα.</p>
  <div class="card"><b>📎 Έχεις το έγγραφο του καθηγητή;</b>${info('Αν ο καθηγητής σου έδωσε αρχείο Word ή PDF με το θέμα ή τις οδηγίες, πάτησε το κουμπί και διάλεξέ το. Η εφαρμογή το διαβάζει, βρίσκει μόνη της τα θέματα (αν δίνει παραπάνω από ένα, διαλέγεις εσύ), τις οδηγίες, τον αριθμό σελίδων, το όριο λέξεων και τη μορφοποίηση, και τα συμπληρώνει παρακάτω.')}<br><button class="sec" id="briefBtn" style="margin-top:8px">Φόρτωσε το έγγραφο του καθηγητή…</button></div>
  ${(S.briefTopics || []).length > 1 ? `<div class="card"><b>Διάλεξε θέμα εργασίας:</b>${S.briefTopics.map((t, i) => `<label class="chk" style="font-weight:400"><input type="radio" name="bt" data-bt="${i}" ${S.topic === t ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div>` : ''}
  <label>Θέμα εργασίας</label><input type="text" id="topic" value="${esc(S.topic)}" placeholder="π.χ. Ασφάλεια και υγιεινή στον χώρο εργασίας">
  <div id="simBox"></div>
  <label>Οδηγίες του εκπαιδευτή (αν υπάρχουν)</label><textarea id="instructions" placeholder="έκταση, δομή, τι πρέπει να περιέχει, προθεσμία…">${esc(S.instructions)}</textarea>
  <div class="row" style="align-items:center;gap:10px;margin-top:6px"><button class="sec small" id="reqBtn" style="flex:0 0 auto">🔍 Αναγνώριση απαιτήσεων από τις οδηγίες</button>${info('Διαβάζει τις οδηγίες και βρίσκει μόνο του τη γραμματοσειρά, το διάστιχο, τη στοίχιση, τα περιθώρια, το όριο λέξεων και τον αριθμό σελίδων. Τα βλέπεις αμέσως παρακάτω και μπαίνουν στις ρυθμίσεις.')}</div>
  ${(S.briefSummary || []).length ? `<div class="card" style="margin:8px 0">✅ <b>Αναγνώρισα:</b> ${esc(S.briefSummary.join(' · '))}</div>` : ''}
  <label>Δική σου εμπειρία ή στοιχεία που θέλεις να μπουν (προαιρετικό αλλά πολύ βοηθά)</label>
  <textarea id="myNotes" placeholder="π.χ. «δουλεύω σε ... και βλέπω ότι ...», παραδείγματα από την πρακτική σου άσκηση">${esc(S.myNotes)}</textarea>
  <div class="card"><b>Σημειώσεις του μαθήματος</b> <span class="hint">(προαιρετικό: pdf, docx, pptx, txt· η εργασία θα βασιστεί κυρίως σε αυτές)</span>
    <div id="cn"></div><button class="sec" id="cnAdd" style="margin-top:8px">+ Πρόσθεσε αρχεία…</button></div>
  <div class="row">
    <div><label>Σελίδες Word (περίπου)</label><input type="number" id="pages" min="2" max="40" value="${S.pages}"></div>
    <div><label>Διαφάνειες PowerPoint</label><input type="number" id="slideCount" min="4" max="30" value="${S.slideCount}"></div>
    <div><label>Διάρκεια παρουσίασης (λεπτά)</label><input type="number" id="minutes" min="2" max="60" value="${S.minutes}"></div>
  </div>
  <label class="chk"><input type="checkbox" id="wantWord" ${S.wantWord ? 'checked' : ''}> Θέλω αρχείο Word</label>
  <label class="chk"><input type="checkbox" id="wantPpt" ${S.wantPpt ? 'checked' : ''}> Θέλω αρχείο PowerPoint (και σημειώσεις παρουσίασης)</label>
  <label class="chk"><input type="checkbox" id="wantPdf" ${S.wantPdf ? 'checked' : ''}> Θέλω και PDF του Word <small>(χρειάζεται εγκατεστημένο Word)</small></label>
  <label class="chk"><input type="checkbox" id="wantGlossary" ${S.wantGlossary ? 'checked' : ''}> Γλωσσάριο όρων στο τέλος του Word</label>
  <div class="card"><b>Λογότυπο σχολής</b> <span class="hint">(μπαίνει πάντα στο Word και στο PowerPoint)</span>
    <div class="row" style="align-items:center;margin-top:8px"><img id="logoPrev" alt="" style="max-height:70px;max-width:200px;flex:0 0 auto;display:none"><span id="logoTxt" class="hint">Δεν έχει επιλεγεί λογότυπο.</span><button class="sec" id="logoBtn" style="flex:0 0 auto">Επιλογή αρχείου…</button></div></div>
  ${designCard()}
  <details open><summary>Στοιχεία εξωφύλλου (αποθηκεύονται για τις επόμενες εργασίες)</summary>
    <div class="row"><div><label>Ονοματεπώνυμο</label><input type="text" id="pName" value="${esc(p.name)}"></div>
    <div><label>ΣΑΕΚ (όνομα σχολής)</label><input type="text" id="pSchool" value="${esc(p.school)}"></div></div>
    <div class="row"><div><label>Ειδικότητα</label><input type="text" id="pSpec" value="${esc(p.specialty)}"></div>
    <div><label>Μάθημα</label><input type="text" id="pCourse" value="${esc(p.course)}"></div></div>
    <div class="row"><div><label>Εκπαιδευτής</label><input type="text" id="pInstr" value="${esc(p.instructor)}"></div>
    <div><label>Εξάμηνο / Τμήμα</label><input type="text" id="pSem" value="${esc(p.semester)}"></div></div>
  </details>`;
  ['topic', 'instructions', 'myNotes'].forEach((k) => bind(k, k));
  bindDesign(); drawSim();
  $('#briefBtn').onclick = loadBrief; $('#reqBtn').onclick = readRequirements;
  view.querySelectorAll('[data-bt]').forEach((r) => r.onchange = () => { S.topic = S.briefTopics[+r.dataset.bt]; persist(); stepTopic(); });
  $('#topic').addEventListener('input', () => { clearTimeout(window.__st); window.__st = setTimeout(drawSim, 700); });
  bind('pages', 'pages', true); bind('slideCount', 'slideCount', true); bind('minutes', 'minutes', true); bind('wantWord', 'wantWord'); bind('wantPpt', 'wantPpt'); bind('wantPdf', 'wantPdf'); bind('wantGlossary', 'wantGlossary');
  $('#pCourse').onchange = () => { const c = ((settings.courses || {})[$('#pCourse').value.trim()]); if (c && !S.topic.trim()) { Object.assign(S, c); stepTopic(); status('Φόρτωσα τις αποθηκευμένες ρυθμίσεις του μαθήματος.'); } };
  ['pName', 'pSchool', 'pSpec', 'pCourse', 'pInstr', 'pSem'].forEach((id) => { $('#' + id).oninput = () => { clearTimeout(window.__pt); window.__pt = setTimeout(saveProfile, 500); }; });
  const drawCN = () => {
    const tot = S.courseNotes.filter((n) => n.use).reduce((x, n) => x + n.chars, 0);
    $('#cn').innerHTML = S.courseNotes.map((n, i) => `<div class="src"><input type="checkbox" data-c="${i}" ${n.use ? 'checked' : ''}><span style="flex:1">${esc(n.name)} <small>(${n.chars.toLocaleString('el-GR')} χαρακτήρες)</small>${n.error ? `<br><small style="color:#a33">${esc(n.error)}</small>` : ''}</span><button class="sec small" data-x="${i}">✕</button></div>`).join('')
      + (tot > 40000 ? '<div class="warn">Οι σημειώσεις είναι πολλές· θα χρησιμοποιηθούν τα πρώτα ~40.000 χαρακτήρες συνολικά.</div>' : '');
    $('#cn').querySelectorAll('[data-c]').forEach((c) => c.onchange = () => { S.courseNotes[+c.dataset.c].use = c.checked; persist(); drawCN(); });
    $('#cn').querySelectorAll('[data-x]').forEach((b) => b.onclick = () => { S.courseNotes.splice(+b.dataset.x, 1); persist(); drawCN(); });
  };
  drawCN();
  $('#openDoc').onclick = async () => {
    try {
      const r = await window.api.call('doc:open'); if (!r.ok) throw new Error(r.error); if (!r.data) return;
      const secs = splitDoc(r.data.text); let docTitle = '';
      if (secs.length > 1 && secs[0].heading === 'Κείμενο' && secs[0].text.length < 120) docTitle = secs.shift().text.split('\n')[0].trim();
      if (S.sections && S.sections.some((s) => s.text) && !confirm('Θα αντικατασταθεί το κείμενο που υπάρχει τώρα στην εφαρμογή. Να συνεχίσω;')) return;
      const nm = r.data.name.replace(/\.[^.]+$/, '');
      S.sections = secs; S.title = S.title || docTitle || S.topic || nm; S.topic = S.topic || docTitle || nm;
      S.review = null; S.coverage = null; S.slides = []; S.speech = null; S.imported = nm; undoStack.length = 0;
      S.maxStep = Math.max(S.maxStep || 0, 3); persist(); go(3);
      status('Άνοιξε το «' + r.data.name + '» με ' + secs.length + ' ενότητες. Μπορείς να το επεξεργαστείς, να ρυθμίσεις τη μορφοποίηση ή να πατήσεις «Διαφοροποίησε όλο το κείμενο».');
    } catch (e) { showErr(e); }
  };
  $('#cnAdd').onclick = async () => { const r = await window.api.call('notes:pick'); if (r.ok && r.data.length) { S.courseNotes.push(...r.data); persist(); drawCN(); } };
  const showLogo = async () => { pvLogo = undefined; pvSchedule(); const d = (await window.api.call('logo:get')).data; $('#logoPrev').style.display = d ? '' : 'none'; if (d) { $('#logoPrev').src = d; $('#logoTxt').textContent = ''; } };
  showLogo();
  if ($('#batchOpen')) $('#batchOpen').onclick = () => batchView();
  $('#logoBtn').onclick = async () => { const r = await window.api.call('logo:pick'); if (r.ok && r.data) showLogo(); };
  const validate = async () => {
    if (!(await window.api.call('logo:get')).data) { showErr(new Error('Διάλεξε πρώτα το λογότυπο της σχολής.')); return false; }
    if (!S.topic.trim()) { showErr(new Error('Γράψε πρώτα το θέμα.')); return false; }
    if (!$('#pSchool').value.trim()) { showErr(new Error('Γράψε το όνομα της ΣΑΕΚ στα στοιχεία σου, για να μπει στο εξώφυλλο και στην παρουσίαση.')); return false; }
    if (!settings.hasKey) { openWelcome(); return false; }
    if (!S.wantWord && !S.wantPpt) { showErr(new Error('Διάλεξε Word ή PowerPoint.')); return false; }
    if (S.simAck !== S.topic && (await similarWorks()).length && !confirm('Έχεις ήδη εργασία με παρόμοιο θέμα (δες την προειδοποίηση κάτω από το θέμα). Θες να ξεκινήσεις νέα παρόλα αυτά;')) { drawSim(); return false; }
    if (S.sections.some((s) => s.text) && confirm('Αυτή η εργασία έχει ήδη κείμενο. Πάτα OK για να συνεχίσεις από εκεί που έμεινες (προτείνεται), ή Άκυρο για να ξεκινήσει από την αρχή (το κείμενο θα αντικατασταθεί).')) { go(3); return false; }
    await saveProfile();
    const cn = (settings.profile || {}).course; if (cn) { const courses = { ...(settings.courses || {}), [cn]: { pages: S.pages, slideCount: S.slideCount, minutes: S.minutes, wantWord: S.wantWord, wantPpt: S.wantPpt, wantPdf: S.wantPdf, wantGlossary: S.wantGlossary, instructions: S.instructions } }; await window.api.call('settings:set', { courses }); settings.courses = courses; }
    return true;
  };
  const hint = document.createElement('p'); hint.className = 'hint'; hint.style.marginTop = '14px';
  hint.innerHTML = '<b>Αυτόματα:</b> κάνω έρευνα σε επιστημονικές βάσεις και στο ίντερνετ, γράφω, ελέγχω και διαλέγω φωτογραφίες· εσύ διαβάζεις και διορθώνεις στο τέλος.<br><b>Βήμα-βήμα:</b> εγκρίνεις κάθε στάδιο ξεχωριστά.';
  view.appendChild(hint);
  bar(false, '⚡ Κάνε τα όλα αυτόματα →', async () => { if (await validate()) autoRun(); });
  const sb = $('#bBack'); sb.style.visibility = 'visible'; sb.textContent = 'Βήμα-βήμα'; sb.onclick = async () => { if (await validate()) { go(1); doResearch(); } };
}
async function saveProfile() {
  if (!$('#pName')) return;
  const profile = { name: $('#pName').value, school: $('#pSchool').value, specialty: $('#pSpec').value, course: $('#pCourse').value, instructor: $('#pInstr').value, semester: $('#pSem').value };
  settings.profile = profile;
  await window.api.call('settings:set', { profile });
}

/* ---------- Βήμα 2: Έρευνα ---------- */
function jobBase() {
  return { topic: S.topic, instructions: S.instructions, myNotes: S.myNotes, pages: S.pages, slideCount: S.slideCount, minutes: S.minutes,
    profile: settings.profile || {}, courseNotes: S.courseNotes, notes: S.notes, sources: S.sources, title: S.title, sections: S.sections, format: getFmt(), limits: S.limits || {}, repeatLevel: S.repeatLevel || 'normal' };
}
async function doResearch(extra) {
  view.innerHTML = '<h1>Ψάχνω πηγές…</h1><p class="hint">Ψάχνω σε επιστημονικές βάσεις (OpenAlex, PubMed) και στο ίντερνετ, και ελέγχω ποιες πηγές είναι αξιόπιστες. Παίρνει περίπου ένα με δύο λεπτά.</p>';
  try { await researchCore(extra); stepResearch(); } catch (e) { stepResearch(); showErr(e); }
}
async function researchCore(extra) {
  const r = await call('research', { ...jobBase(), extra }, 'Αναζήτηση σε επιστημονικές βάσεις και στο ίντερνετ…');
  S.notes = r.notes; S.sources = r.sources; S.scholarInfo = { count: r.scholarCount, err: r.scholarErr, searched: r.searched }; persist();
}
const REL = { scholar: '🎓', high: '🏛', medium: '🌐', low: '⚠' };
function stepResearch() {
  renderNav();
  const si = S.scholarInfo || {};
  const nS = S.sources.filter((s) => s.kind === 'scholar').length;
  view.innerHTML = `
  <h1>Έρευνα και πηγές</h1>
  <p class="hint">Βρήκα <b>${nS}</b> επιστημονικά άρθρα και <b>${S.sources.length - nS}</b> ιστοσελίδες. Οι πηγές με 🎓 και 🏛 είναι οι πιο αξιόπιστες· οι ⚠ είναι ξετσεκαρισμένες.</p>
  ${si.searched === false ? '<div class="warn">Η αναζήτηση στο ίντερνετ ήταν απασχολημένη· οι σημειώσεις βγήκαν χωρίς ιστοσελίδες. Πάτα «Ξανά έρευνα» σε λίγο.</div>' : ''}
  ${!nS ? `<div class="warn">Δεν βρέθηκαν επιστημονικά άρθρα${si.err ? ' (' + esc(si.err) + ')' : ''}. Για καλύτερη εργασία δοκίμασε «Ξανά έρευνα» ή πρόσθεσε δική σου πηγή.</div>` : ''}
  ${S.sources.length ? '' : '<div class="warn">⚠ Δεν βρέθηκαν πηγές. Χωρίς πηγές η εργασία δεν θα έχει παραπομπές και θα χρειαστεί να βάλεις μόνος σου βιβλιογραφία.</div>'}
  <div id="srcs">${S.sources.map((s, i) => `<div class="card" style="padding:8px 12px"><label class="chk" style="margin:0;align-items:flex-start"><input type="checkbox" data-i="${i}" ${s.use ? 'checked' : ''}><span style="flex:1">${REL[s.rel] || ''} <b>${esc(s.kind === 'scholar' ? s.title : (s.title || s.uri))}</b><br><small>${s.kind === 'scholar' ? esc((s.authors || []).slice(0, 3).join(', ') + ' (' + (s.year || '') + '), ' + (s.journal || '') + ' · ' + s.db + (s.cites ? ' · ' + s.cites + ' αναφορές' : '')) : esc(s.relLabel || '')}${s.offTopic ? ' · ⚠ μάλλον άσχετο με το θέμα' : ''}${s.alive === false ? ' · ❌ ο σύνδεσμος δεν ανοίγει' : s.alive === true ? ' · ✅ ο σύνδεσμος ανοίγει' : ''}</small>
    <br><a href="${esc(s.uri)}" target="_blank" style="font-size:13px">άνοιγμα πηγής</a></span></label>${s.abstract ? `<details><summary style="font-weight:500;font-size:14px">Περίληψη</summary><small>${esc(s.abstract.slice(0, 900))}</small></details>` : ''}</div>`).join('')}</div>
  <details><summary>+ Πρόσθεσε δική σου πηγή</summary><div class="row"><input type="text" id="addT" placeholder="Τίτλος (π.χ. βιβλίο του μαθήματος)"><input type="text" id="addU" placeholder="Σύνδεσμος ή αναφορά"><button class="sec" id="addS" style="flex:0 0 auto">Πρόσθεση</button></div></details>
  <label>Σημειώσεις έρευνας (μπορείς να τις αλλάξεις)</label><textarea id="notes" class="tall">${esc(S.notes)}</textarea>
  <label>Ξαναψάξε με άλλη κατεύθυνση (προαιρετικό)</label>
  <div class="row"><input type="text" id="extra" placeholder="π.χ. περισσότερα για την Ελλάδα, ή εστίασε στα μέτρα προστασίας"><button class="sec" id="redo" style="flex:0 0 auto">Ξανά έρευνα</button></div>`;
  $('#notes').oninput = (e) => { S.notes = e.target.value; persist(); };
  view.querySelectorAll('[data-i]').forEach((c) => c.onchange = () => { S.sources[+c.dataset.i].use = c.checked; persist(); });
  $('#addS').onclick = () => { const t = $('#addT').value.trim(), u = $('#addU').value.trim(); if (!t && !u) return; S.sources.unshift({ kind: 'web', title: t || u, uri: u, use: true, rel: 'medium', relLabel: 'Δική σου πηγή' }); persist(); stepResearch(); };
  $('#redo').onclick = () => { if (S.notes && S.sources.length && !confirm('Έχεις ήδη έρευνα και πηγές για αυτή την εργασία. Να γίνει νέα αναζήτηση (θα προστεθούν ή θα αλλάξουν πηγές);')) return; doResearch($('#extra').value); };
  bar(true, 'Φτιάξε το περίγραμμα →', async () => {
    if (!S.notes.trim()) return showErr(new Error('Οι σημειώσεις είναι κενές.'));
    try { await outlineCore(); go(2); } catch (e) { showErr(e); }
  });
}
async function outlineCore() {
  const r = await call('outline', jobBase(), 'Φτιάχνω περίγραμμα…');
  S.title = r.title; S.sections = r.sections.map((s) => ({ ...s, text: '' })); S.chosenImages = {}; S.review = null; S.slides = []; S.speech = null; S.imagesAuto = false;
  Object.keys(imgCache).forEach((k) => delete imgCache[k]);
}

/* ---------- Βήμα 3: Περίγραμμα ---------- */
const ANGLES = [['', 'Αυτόματα'], ['theory', 'Θεωρητικά'], ['example', 'Με παραδείγματα'], ['compare', 'Με σύγκριση'], ['practical', 'Πρακτικά βήματα']];
const isConcl = (s) => /συμπερασμ/i.test(s.heading || '');
function insertSection(sec) {
  const ns = { ...sec, text: '', angle: '' };
  const k = S.sections.findIndex(isConcl);
  if (k >= 0) S.sections.splice(k, 0, ns); else S.sections.push(ns);
  persist();
}
function stepOutline() {
  view.innerHTML = `<h1>Περίγραμμα</h1><p class="hint">Έτσι θα χωριστεί η εργασία. Μπορείς να αλλάξεις τίτλους, σημεία, σειρά και τρόπο γραφής, ή να ζητήσεις προτάσεις.</p>
  <label>Τίτλος εργασίας</label><input type="text" id="title" value="${esc(S.title)}">
  <div class="card" style="margin-top:12px"><b>💡 Προτάσεις</b>
    <div class="row" style="margin-top:8px"><button class="sec" id="bStruct">Δες 3 διαφορετικές δομές</button><button class="sec" id="bNext">Τι να προσθέσω ακόμη;</button></div>
    <div id="sugg"></div></div>
  <div id="secs"></div>
  <div class="card"><b>+ Δική σου ενότητα</b><p class="hint">Γράψε μόνο τον τίτλο· τα σημεία συμπληρώνονται αυτόματα.</p>
    <div class="row"><input type="text" id="myHead" placeholder="π.χ. Μέτρα πρόληψης στον χώρο εργασίας"><button id="addMine" style="flex:0 0 auto">Πρόσθεσε</button></div></div>`;
  $('#title').oninput = (e) => { S.title = e.target.value; persist(); };
  const wrap = $('#secs');
  const draw = () => {
    wrap.innerHTML = S.sections.map((s, i) => `<div class="card secbox"><div class="col">
      <input type="text" data-h="${i}" value="${esc(s.heading)}" style="font-weight:700">
      <textarea data-p="${i}" style="min-height:70px;margin-top:6px">${esc(s.points.join('\n'))}</textarea>
      <div class="row" style="margin-top:6px;align-items:center"><small style="flex:0 0 auto">Τρόπος γραφής:</small><select data-a="${i}" style="flex:1">${ANGLES.map(([v, l]) => `<option value="${v}" ${s.angle === v ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="sec small" data-fill="${i}" style="flex:0 0 auto" title="Συμπλήρωσε τα σημεία από τον τίτλο">✨ Σημεία</button></div></div>
      <div><button class="sec small" data-up="${i}">↑</button><br><button class="sec small" data-dn="${i}" style="margin-top:4px">↓</button><br><button class="sec small" data-del="${i}" style="margin-top:4px">✕</button></div></div>`).join('');
    wrap.querySelectorAll('[data-h]').forEach((el) => el.oninput = () => { S.sections[+el.dataset.h].heading = el.value; persist(); });
    wrap.querySelectorAll('[data-p]').forEach((el) => el.oninput = () => { S.sections[+el.dataset.p].points = el.value.split('\n').filter(Boolean); persist(); });
    wrap.querySelectorAll('[data-a]').forEach((el) => el.onchange = () => { S.sections[+el.dataset.a].angle = el.value; persist(); });
    wrap.querySelectorAll('[data-fill]').forEach((b) => b.onclick = async () => { const i = +b.dataset.fill; try { const f = await call('fillSection', { job: jobBase(), heading: S.sections[i].heading }, 'Συμπληρώνω τα σημεία…'); Object.assign(S.sections[i], { points: f.points, imageQuery: f.imageQuery, imageQuery2: f.imageQuery2, diagramIdea: f.diagramIdea }); persist(); draw(); } catch (e) { showErr(e); } });
    const mv = (i, d) => { const j = i + d; if (j < 0 || j >= S.sections.length) return; [S.sections[i], S.sections[j]] = [S.sections[j], S.sections[i]]; persist(); draw(); };
    wrap.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => mv(+b.dataset.up, -1));
    wrap.querySelectorAll('[data-dn]').forEach((b) => b.onclick = () => mv(+b.dataset.dn, 1));
    wrap.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { S.sections.splice(+b.dataset.del, 1); persist(); draw(); });
  };
  draw();
  $('#addMine').onclick = async () => {
    const h = $('#myHead').value.trim(); if (!h) return;
    try { const f = await call('fillSection', { job: jobBase(), heading: h }, 'Συμπληρώνω την ενότητά σου…'); insertSection(f); $('#myHead').value = ''; draw(); } catch (e) { showErr(e); }
  };
  $('#bNext').onclick = async () => {
    try {
      const r = await call('nextSuggestions', jobBase(), 'Σκέφτομαι ενότητες που λείπουν…');
      $('#sugg').innerHTML = r.map((o, k) => `<div class="card" style="margin-top:8px"><b>${esc(o.section.heading)}</b><br><small>${esc(o.why)}</small><br><small>${o.section.points.map(esc).join(' · ')}</small><br><button class="sec small" data-add="${k}" style="margin-top:6px">+ Πρόσθεσε</button></div>`).join('') || '<p class="hint">Δεν βρήκα κάτι που λείπει.</p>';
      $('#sugg').querySelectorAll('[data-add]').forEach((b) => b.onclick = () => { insertSection(r[+b.dataset.add].section); b.disabled = true; b.textContent = '✓ Προστέθηκε'; draw(); });
    } catch (e) { showErr(e); }
  };
  $('#bStruct').onclick = async () => {
    try {
      const r = await call('structures', jobBase(), 'Σκέφτομαι διαφορετικές δομές…');
      $('#sugg').innerHTML = r.map((o, k) => `<div class="card" style="margin-top:8px"><b>${esc(o.name)}</b><br><small>${esc(o.desc)}</small><ol style="margin:6px 0 6px 20px;font-size:14px">${o.sections.map((s) => '<li>' + esc(s.heading) + '</li>').join('')}</ol><button class="sec small" data-pick="${k}">Διάλεξε αυτή τη δομή</button></div>`).join('');
      $('#sugg').querySelectorAll('[data-pick]').forEach((b) => b.onclick = () => {
        if (S.sections.some((s) => s.text) && !confirm('Η νέα δομή θα αντικαταστήσει τις ενότητες και το κείμενο που έχεις ήδη γράψει. Συνέχεια;')) return;
        S.sections = r[+b.dataset.pick].sections.map((s) => ({ ...s, text: '', angle: '' })); S.chosenImages = {}; S.review = null; S.slides = []; S.speech = null; S.coverage = null; S.imagesAuto = false; persist(); $('#sugg').innerHTML = ''; draw();
      });
    } catch (e) { showErr(e); }
  };
  bar(true, 'Γράψε το κείμενο →', () => { if (!S.sections.length) return showErr(new Error('Χρειάζεται τουλάχιστον μία ενότητα.')); go(3); writeAll(); });
}

/* ---------- Βήμα 4: Κείμενο ---------- */
async function writeSection(i) {
  S.slides = []; S.speech = null; S.sections[i].text = await call('section', { job: jobBase(), idx: i }, `Γράφω την ενότητα ${i + 1} από ${S.sections.length}…`);
  persist();
}
async function writeAll() {
  try { await formatCore(); } catch {}
  stepText();
  try {
    await parallel(S.sections.map((_, i) => i).filter((i) => !S.sections[i].text), PAR, async (i) => { await writeSection(i); stepText(true); });
  } catch (e) { showErr(e); return; }
  status('Το κείμενο είναι έτοιμο. Ξεκινά ο αυτόματος έλεγχος…'); stepText(true);
  await polish();
}
// Αυτόματος έλεγχος και διόρθωση σε όλο το κείμενο, σε κύκλους, μέχρι να μην μείνουν παρατηρήσεις (ή να μην βελτιώνεται άλλο)
let inAuto = false;
// Πρόοδος του τελικού ελέγχου: τι κάνει τώρα, σε ποιον κύκλο είναι, πόση ώρα πέρασε, και κουμπί διακοπής
const PG = { on: false, stop: false, t0: 0, timer: null };
function pgBox() {
  let b = $('#pgBox');
  if (!b) { b = document.createElement('div'); b.id = 'pgBox'; b.className = 'hidden'; b.innerHTML = '<div class="pgt"><b id="pgTitle"></b><span id="pgTime"></span></div><div class="pgbar"><i id="pgFill"></i></div><div id="pgDetail"></div><div class="pgfoot"><span id="pgHint"></span><button class="sec pgstop" id="pgStop">⏹ Σταμάτα εδώ</button></div>'; document.body.appendChild(b); b.querySelector('#pgStop').onclick = () => { PG.stop = true; $('#pgDetail').textContent = 'Σταματάω μόλις τελειώσει το τρέχον βήμα… (κρατάω ό,τι έχει διορθωθεί)'; $('#pgStop').disabled = true; }; }
  return b;
}
function pgStart(title) {
  PG.on = true; PG.stop = false; PG.t0 = Date.now(); const b = pgBox(); b.classList.remove('hidden'); $('#pgStop').disabled = false; $('#pgTitle').textContent = title; $('#pgHint').textContent = ''; pgSet(0, 'Ξεκινάω…');
  clearInterval(PG.timer); PG.timer = setInterval(() => { const s = Math.round((Date.now() - PG.t0) / 1000); const t = $('#pgTime'); if (t) t.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000);
}
function pgSet(frac, detail, hint) { const f = $('#pgFill'); if (f) f.style.width = Math.max(3, Math.min(100, Math.round(frac * 100))) + '%'; const d = $('#pgDetail'); if (d && detail) d.textContent = detail; if (hint !== undefined) { const h = $('#pgHint'); if (h) h.textContent = hint; } }
function pgEnd() { PG.on = false; clearInterval(PG.timer); const b = $('#pgBox'); if (b) b.classList.add('hidden'); }

// Τρόποι λειτουργίας: πόσοι κύκλοι, πόσοι από αυτούς με πλήρη έλεγχο AI, μέχρι ποιον κύκλο διορθώνονται και τα μικροπροβλήματα, και χρονικό όριο
const POL_MODES = {
  fast:     { label: 'Γρήγορος',     max: 1, ai: 1, low: 0, secs: 150 },
  balanced: { label: 'Ισορροπημένος', max: 3, ai: 2, low: 2, secs: 420 },
  deep:     { label: 'Ενδελεχής',    max: 5, ai: 3, low: 4, secs: 900 }
};
const SEVW = { high: 5, med: 2, low: 1 };
async function polish() {
  // Έξυπνη κατανομή: ο 1ος κύκλος κάνει πλήρη έλεγχο AI· οι επόμενοι επαληθεύουν με AI μόνο αν χρειάζεται
  // (αν οι εκκρεμότητες ήταν μόνο τοπικές, ο έλεγχος είναι τοπικός και άμεσος)· οι ενότητες με τα σοβαρότερα
  // προβλήματα διορθώνονται πρώτες· και ο έλεγχος σταματά όταν τελειώσει ο χρόνος ή δεν βελτιώνεται άλλο.
  const M = POL_MODES[S.polishMode] || POL_MODES.balanced; const MAX = M.max;
  let prev = Infinity, rounds = 0, fixedTotal = 0, prevOnlyLocal = false, aiUsed = 0; const roundMs = [];
  if (!S.draft0 || S.draft0.length !== S.sections.length) S.draft0 = S.sections.map((x) => x.text || ''); // πριν τον τελικό έλεγχο, για την εξαγωγή αλλαγών
  pgStart('🔍 Τελικός έλεγχος και διόρθωση');
  try {
    for (let round = 0; round <= MAX; round++) {
      if (PG.stop) break;
      if (round > 0 && (Date.now() - PG.t0) / 1000 > M.secs) { status('Ο έλεγχος σταμάτησε γιατί έφτασε το χρονικό όριο του τρόπου «' + M.label + '». Ό,τι διορθώθηκε μέχρι εδώ έχει κρατηθεί.'); PG.limitHit = true; break; }
      const t1 = Date.now(); const localOnly = aiUsed >= M.ai || (round >= 1 && prevOnlyLocal);
      if (!localOnly) aiUsed++;
      pgSet(round / (MAX + 1), localOnly ? `Κύκλος ${round + 1}: γρήγορος έλεγχος για επαναλήψεις, κομμένα και λάθη…` : `Κύκλος ${round + 1}: διαβάζω όλο το κείμενο και το συγκρίνω με τις πηγές…`, roundMs.length ? `Ο προηγούμενος κύκλος κράτησε ${Math.round(roundMs[roundMs.length - 1] / 1000)} δευτ. Συνήθως χρειάζονται 1–2 κύκλοι ακόμη.` : 'Ο πρώτος κύκλος είναι ο πιο αργός (1–3 λεπτά).');
      try { const c = await call('cleanup', S.sections.map((s) => ({ text: s.text }))); if (c && c.changes) { S.sections.forEach((s, i) => { if (c.texts[i] !== undefined) s.text = c.texts[i]; }); persist(); } } catch {}
      try {
        const r = await call('review', { ...jobBase(), localOnly }, `Αυτόματος έλεγχος όλου του κειμένου (κύκλος ${round + 1})…`);
        S.review = r.map((x) => ({ ...x, on: x.category !== 'ΕΛΕΓΧΟΣ' })); persist();
      } catch (e) { if (round === 0) showErr(e); break; }
      const MK = /\[\[ΕΛΕΓΧΟΣ:\s*([^\]]*)\]\]/g;
      const markerItems = [];
      S.sections.forEach((s, si) => { let m; MK.lastIndex = 0; while ((m = MK.exec(s.text || ''))) markerItems.push({ sectionIndex: si, category: 'ΕΛΕΓΧΟΣ', quote: (s.text.slice(Math.max(0, m.index - 140), m.index).split(/(?<=[.!;])\s/).pop() || '').trim().slice(-160), problem: 'Σημείο που χρειάζεται επιβεβαίωση: ' + m[1].trim(), fix: 'Αφαίρεσε τον ισχυρισμό ή άλλαξέ τον ώστε να στηρίζεται μόνο στις πηγές. Μην επινοήσεις στοιχεία.', severity: 'med' }); });
      // από τον 3ο κύκλο και μετά διορθώνονται μόνο τα σοβαρά, για να μη γυρίζει ο έλεγχος για μικρολεπτομέρειες
      const todo = [...S.review.filter((x) => x.on && !(x.category === 'ΕΛΕΓΧΟΣ' && !x.quote) && (round < M.low || x.severity !== 'low')), ...markerItems];
      if (!todo.length || round === MAX || PG.stop) { roundMs.push(Date.now() - t1); break; }
      if (todo.length >= prev) { roundMs.push(Date.now() - t1); break; } // δεν βελτιώνεται άλλο
      prev = todo.length; prevOnlyLocal = todo.every((x) => x.source === 'local' || x.category === 'ΕΛΕΓΧΟΣ');
      S.fixLog = [...(S.fixLog || []), ...todo.map((x) => ({ r: round + 1, s: x.sectionIndex, c: x.category, v: x.severity, p: String(x.problem || '').slice(0, 220), q: String(x.quote || '').slice(0, 120) }))].slice(-300);
      const by = {}; todo.forEach((x) => (by[x.sectionIndex] = by[x.sectionIndex] || []).push(x));
      const keys = Object.keys(by).sort((a, b) => by[b].reduce((q, x) => q + (SEVW[x.severity] || 2), 0) - by[a].reduce((q, x) => q + (SEVW[x.severity] || 2), 0)); let done = 0; const tPh = Date.now();
      pgSet((round + 0.4) / (MAX + 1), `Κύκλος ${round + 1}: βρέθηκαν ${todo.length} σημεία σε ${keys.length} ενότητες. Διορθώνω…`);
      await parallel(keys, 6, async (idx) => {
        if (PG.stop || (Date.now() - PG.t0) / 1000 > M.secs * 1.5) return;
        try { S.sections[+idx].text = await call('fixSection', { job: jobBase(), idx: +idx, fixes: by[idx] }, `Διορθώνω την ενότητα ${+idx + 1} (κύκλος ${round + 1})…`); fixedTotal += by[idx].length; } catch {}
        done++; const eta = Math.round((Date.now() - tPh) / done * (keys.length - done) / 1000); pgSet((round + 0.4 + 0.6 * done / keys.length) / (MAX + 1), `Κύκλος ${round + 1}: διορθώθηκαν ${done} από ${keys.length} ενότητες (${todo.length} σημεία)${eta > 5 && done < keys.length ? ` · περίπου ${eta} δευτ. ακόμη για αυτό το βήμα` : ''}`);
      });
      S.slides = []; S.speech = null; rounds++; roundMs.push(Date.now() - t1); persist(); if (S.step === 3 && !inAuto) stepText(true);
    }
    S.rounds = (S.rounds || 0) + rounds;
    if (!PG.stop && String(S.instructions || '').trim()) { pgSet(0.95, 'Τελευταίο βήμα: έλεγχος αν καλύφθηκαν οι οδηγίες του εκπαιδευτή…'); try { S.coverage = await call('coverage', jobBase(), 'Έλεγχος κάλυψης των οδηγιών του εκπαιδευτή…'); } catch {} }
    const wasStopped = PG.stop; const hitLimit = PG.limitHit; PG.limitHit = false;
    persist();
    if (S.step === 3 && !inAuto) stepText(true);
    if (!hitLimit) status(wasStopped ? `Ο έλεγχος σταμάτησε. Διορθώθηκαν ${fixedTotal} σημεία μέχρι εκεί.` : `Ο τελικός έλεγχος τελείωσε: ${rounds} κύκλοι διόρθωσης, ${fixedTotal} σημεία διορθώθηκαν.`);
    return rounds;
  } finally { pgEnd(); }
}
async function runReview() {
  try {
    const r = await call('review', jobBase(), 'Έλεγχος ποιότητας (πηγές, επαναλήψεις, υπερβολές, ορθογραφία)…');
    S.review = r.map((x) => ({ ...x, on: !['ΕΛΕΓΧΟΣ'].includes(x.category) })); persist(); stepText(true);
  } catch (e) { showErr(e); }
}
async function fixSelected() {
  const sel = (S.review || []).filter((x) => x.on);
  if (!sel.length) return;
  const by = {};
  sel.forEach((x) => (by[x.sectionIndex] = by[x.sectionIndex] || []).push(x));
  try {
    pushUndo();
    for (const idx of Object.keys(by)) {
      S.sections[+idx].text = await call('fixSection', { job: jobBase(), idx: +idx, fixes: by[idx] }, `Διορθώνω την ενότητα ${+idx + 1}…`);
    }
    S.slides = []; S.speech = null; persist();
    await polish();
  } catch (e) { showErr(e); }
}
function coveragePanel() {
  const ins = String(S.instructions || '').trim();
  if (!ins && !(S.coverage && S.coverage.length)) return '';
  const ic = { ok: '✅', partial: '🟡', missing: '❌' };
  const cov = S.coverage || []; const bad = cov.filter((c) => c.status !== 'ok' && c.kind !== 'format' && c.fix);
  const ready = S.sections.length && S.sections.every((s) => s.text);
  return `<div class="card" id="covCard"><b>📋 Οδηγίες του καθηγητή και έλεγχος</b> ${info('Εδώ βλέπεις τις οδηγίες που έδωσε ο καθηγητής και μπορείς να τις διορθώσεις ή να βάλεις νέες. Το «Διάβασε ξανά και έλεγξε» τις ξαναδιαβάζει, ρυθμίζει μόνο του τη μορφοποίηση και το όριο λέξεων και ελέγχει μία μία τις απαιτήσεις πάνω στο κείμενο που έχεις τώρα. Όπου κάτι λείπει, το «Διόρθωσε ό,τι λείπει» το συμπληρώνει μόνο στην ενότητα που χρειάζεται. ✅ καλύπτεται, 🟡 εν μέρει, ❌ λείπει.')}
    <textarea id="covIns" placeholder="Γράψε ή επικόλλησε τις οδηγίες του καθηγητή…" style="min-height:70px;margin-top:6px">${esc(S.instructions || '')}</textarea>
    <div class="row" style="gap:8px;margin-top:8px"><button class="ok small" id="covRead" style="flex:0 0 auto" ${ins && ready ? '' : 'disabled'}>🔄 Διάβασε ξανά και έλεγξε</button>${bad.length ? `<button class="sec small" id="covFix" style="flex:0 0 auto">🛠 Διόρθωσε ό,τι λείπει (${bad.length})</button>` : ''}</div>
    ${S.coveredAt ? `<p class="hint" style="margin:6px 0 0">Τελευταίος έλεγχος: ${esc(S.coveredAt)}</p>` : ''}
    ${cov.map((c) => `<div style="margin:6px 0">${ic[c.status]} <b>${esc(c.req)}</b>${c.kind === 'format' ? ' <small>(μορφοποίηση)</small>' : ''}<br><small>${esc(c.note)}${c.status !== 'ok' && c.fix ? ` <i>→ ${esc(c.fix)}</i>` : ''}</small></div>`).join('')}</div>`;
}
// Ξαναδιαβάζει τις οδηγίες (μορφοποίηση, όρια λέξεων) και ξανατρέχει τον έλεγχο κάλυψης πάνω στο τρέχον κείμενο
async function recheckInstructions() {
  try {
    const t = $('#covIns'); if (t) { S.instructions = t.value; persist(); }
    if (!String(S.instructions || '').trim()) return status('Γράψε πρώτα τις οδηγίες του καθηγητή.');
    await formatCore(true);
    S.coverage = await call('coverage', jobBase(), 'Έλεγχος του κειμένου με βάση τις οδηγίες του καθηγητή…');
    S.coveredAt = new Date().toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short' }); persist(); stepText(true);
    const n = S.coverage.filter((c) => c.status !== 'ok').length;
    status(n ? `Ο έλεγχος τελείωσε: ${n} απαιτήσεις θέλουν δουλειά.` : 'Ο έλεγχος τελείωσε: καλύπτονται όλες οι οδηγίες.');
  } catch (e) { showErr(e); }
}
// Συμπληρώνει μόνο ό,τι λείπει από τις οδηγίες, στις ενότητες που χρειάζεται, και ξανατρέχει τον έλεγχο
async function fixCoverage() {
  const bad = (S.coverage || []).filter((c) => c.status !== 'ok' && c.kind !== 'format' && c.fix);
  if (!bad.length) return;
  try {
    pushUndo(); const by = {};
    bad.forEach((c) => { const idx = c.section !== null && c.section !== undefined ? c.section : 0; (by[idx] = by[idx] || []).push({ sectionIndex: idx, category: 'ΟΔΗΓΙΕΣ', quote: '', problem: `Δεν καλύπτεται η απαίτηση: ${c.req}. ${c.note}`, fix: c.fix }); });
    await parallel(Object.keys(by), PAR, async (idx) => { S.sections[+idx].text = await call('fixSection', { job: jobBase(), idx: +idx, fixes: by[idx] }, `Συμπληρώνω ό,τι λείπει στην ενότητα ${+idx + 1}…`); });
    S.slides = []; S.speech = null; persist();
    await recheckInstructions();
  } catch (e) { showErr(e); }
}
// Εκτίμηση βαθμού (ιδέα: Grade Preview του Grammarly)
function gradePanel() {
  const g = S.grade, ready = S.sections.length && S.sections.every((x) => x.text);
  const col = (v) => (v >= 8 ? '#4a7c59' : v >= 6 ? '#d9a400' : '#c0392b');
  const fixable = g ? g.improvements.filter((x) => x.section !== null) : [];
  return `<div class="card" id="gradeCard"><b>🎓 Εκτίμηση βαθμού</b> ${info('Το πρόγραμμα διαβάζει την εργασία όπως θα τη διάβαζε ένας αυστηρός αλλά δίκαιος εκπαιδευτής, με βάση τις οδηγίες που έδωσε ο καθηγητής σου, και δίνει μια ΕΚΤΙΜΗΣΗ βαθμού από 1 έως 10 με τους λόγους. Δεν είναι ο πραγματικός βαθμός. Από κάτω βλέπεις τι θα ανέβαζε τον βαθμό και μπορείς να το διορθώσεις με ένα πάτημα.')}
    <div class="row" style="gap:8px;margin-top:6px;align-items:center"><button class="ok small" id="gradeRun" style="flex:0 0 auto" ${ready ? '' : 'disabled'}>${g ? '🔄 Ξαναϋπολόγισε' : '🎓 Εκτίμησε τον βαθμό'}</button>${g && g.stale ? '<small style="color:#a15c00">Το κείμενο άλλαξε· ξαναϋπολόγισε για νέο βαθμό.</small>' : ''}</div>
    ${g ? `<div style="display:flex;gap:14px;align-items:center;margin:10px 0"><div style="font-size:34px;font-weight:700;color:${col(g.score)}">${String(g.score).replace('.', ',')}<small style="font-size:16px;color:var(--mute)">/10</small></div><div style="flex:1">${esc(g.summary)}${(S.gradeHist || []).length > 1 ? `<br><small class="hint">Πορεία: ${S.gradeHist.map((h) => String(h.score).replace('.', ',')).join(' → ')}</small>` : ''}</div></div>
      ${g.criteria.map((c) => `<div style="margin:5px 0"><div style="display:flex;justify-content:space-between;font-size:13.5px"><span>${esc(c.name)}</span><b style="color:${col(c.score)}">${String(c.score).replace('.', ',')}</b></div><div style="height:7px;background:var(--soft);border-radius:4px"><div style="height:7px;width:${c.score * 10}%;background:${col(c.score)};border-radius:4px"></div></div><small class="hint">${esc(c.comment)}</small></div>`).join('')}
      ${g.improvements.length ? `<div style="margin-top:10px"><b>Τι θα ανέβαζε τον βαθμό</b> ${fixable.length > 1 ? `<button class="sec small" id="gradeFixAll" style="margin-left:8px">🛠 Διόρθωσέ τα όλα (${fixable.length})</button>` : ''}${g.improvements.map((x, k) => `<div style="margin:6px 0">${k + 1}. ${esc(x.action)}${x.section !== null ? ` <small>(ενότητα ${x.section + 1})</small> <button class="sec small" data-gfix="${k}" style="margin-left:6px">Διόρθωσε</button>` : ' <small>(αφορά όλη την εργασία)</small>'}</div>`).join('')}</div>` : ''}
      <p class="hint" style="margin-top:8px">Είναι εκτίμηση από το πρόγραμμα, όχι ο πραγματικός βαθμός.</p>` : ''}</div>`;
}
async function gradeRun() {
  try {
    const r = await call('grade:estimate', jobBase(), 'Εκτιμώ τον βαθμό με βάση τα κριτήρια του εκπαιδευτή…');
    S.grade = r; S.gradeHist = [...(S.gradeHist || []), { at: Date.now(), score: r.score }].slice(-8); persist(); stepText(true);
  } catch (e) { showErr(e); }
}
async function gradeFix(list) {
  if (!list.length) return;
  try {
    pushUndo(); const by = {};
    list.forEach((x) => { (by[x.section] = by[x.section] || []).push({ sectionIndex: x.section, category: 'ΒΑΘΜΟΣ', quote: '', problem: x.action, fix: x.fix }); });
    histSrc = 'εκτίμηση βαθμού';
    await parallel(Object.keys(by), PAR, async (idx) => { S.sections[+idx].text = await call('fixSection', { job: jobBase(), idx: +idx, fixes: by[idx] }, `Βελτιώνω την ενότητα ${+idx + 1}…`); });
    S.slides = []; S.speech = null; if (S.grade) S.grade.stale = true; persist(); stepText(true);
    status('Έγιναν οι διορθώσεις. Πάτα «Ξαναϋπολόγισε» για νέο βαθμό.');
  } catch (e) { showErr(e); }
}

async function secondOpinion() {
  try {
    const r = await call('review', { ...jobBase(), alt: true }, 'Δεύτερη γνώμη από άλλο μοντέλο…');
    const have = new Set((S.review || []).map((x) => x.sectionIndex + '|' + (x.quote || '').slice(0, 25)));
    const extra = r.filter((x) => x.source === 'ai' && !have.has(x.sectionIndex + '|' + (x.quote || '').slice(0, 25))).map((x) => ({ ...x, on: true, category: x.category }));
    S.review = [...(S.review || []), ...extra]; persist(); stepText(true);
    status(extra.length ? `Η δεύτερη γνώμη βρήκε ${extra.length} νέες παρατηρήσεις.` : 'Η δεύτερη γνώμη δεν βρήκε κάτι επιπλέον.');
  } catch (e) { showErr(e); }
}
const SEV = { high: ['🔴', 'σοβαρό'], med: ['🟠', 'μέτριο'], low: ['⚪', 'μικρό'] };
function repeatPanel() {
  const lv = S.repeatLevel || 'normal'; const pm = S.polishMode || 'balanced';
  return `<div class="row" style="align-items:center;gap:10px;margin:6px 0"><b>🔁 Επαναλήψεις</b> ${info('Στον τελικό έλεγχο το πρόγραμμα ψάχνει φράσεις που ξαναγυρνούν, προτάσεις που ξεκινούν συνέχεια με τα ίδια λόγια και παραγράφους που λένε το ίδιο με άλλα λόγια, και τις ξαναγράφει ή τις αφαιρεί. Αυστηρός = πιάνει και μικρές επαναλήψεις (περισσότερες αλλαγές).')}
    <select id="repLvl" style="flex:0 0 auto;width:auto"><option value="loose" ${lv === 'loose' ? 'selected' : ''}>Χαλαρός</option><option value="normal" ${lv === 'normal' ? 'selected' : ''}>Κανονικός</option><option value="strict" ${lv === 'strict' ? 'selected' : ''}>Αυστηρός</option></select>
    <b style="margin-left:10px">⚖ Τελικός έλεγχος</b> ${info('Γρήγορος: 1 κύκλος, μόνο τα σοβαρά, έως ~2,5 λεπτά. Ισορροπημένος: συνήθως 2–3 κύκλοι, έως ~7 λεπτά. Ενδελεχής: πολλοί κύκλοι και διορθώνει και τις μικρολεπτομέρειες, έως ~15 λεπτά. Στο τέλος δεν χάνεται τίποτα αν τον σταματήσεις.')}
    <select id="polMode" style="flex:0 0 auto;width:auto"><option value="fast" ${pm === 'fast' ? 'selected' : ''}>Γρήγορος</option><option value="balanced" ${pm === 'balanced' ? 'selected' : ''}>Ισορροπημένος</option><option value="deep" ${pm === 'deep' ? 'selected' : ''}>Ενδελεχής</option></select></div>`;
}
function reviewPanel() {
  const r = S.review;
  if (!r.length) return '<div class="card"><b>✅ Έλεγχος ποιότητας:</b> δεν βρέθηκαν σημαντικά προβλήματα. Διάβασε πάντως το κείμενο.<br><button class="sec small" id="reRev" style="margin-top:8px">🔍 Αυτόματος έλεγχος ξανά</button> <button class="sec small" id="op2" style="margin-top:8px">🔎 Δεύτερη γνώμη</button></div>';
  const counts = {}; r.forEach((x) => { counts[x.category] = (counts[x.category] || 0) + 1; });
  const fl = S.revFilter && counts[S.revFilter] ? S.revFilter : null;
  const chip = (id, label, n) => `<button class="${(fl || '') === id ? 'ok' : 'sec'} small" data-fl="${esc(id)}" style="flex:0 0 auto">${esc(label)} (${n})</button>`;
  const shown = r.map((x, i) => [x, i]).filter(([x]) => !fl || x.category === fl);
  return `<div class="card"><b>🔍 Έλεγχος ποιότητας: ${r.length} παρατηρήσεις</b> ${info('Το πρόγραμμα διαβάζει την εργασία σαν διορθωτής και σημειώνει προβλήματα: ισχυρισμούς χωρίς πηγή, επαναλήψεις, λάθη, ύφος που δεν ταιριάζει, κάτι που λείπει από τις οδηγίες. 🔴 είναι τα σοβαρά, 🟠 τα μέτρια, ⚪ τα μικρά. Τα κουμπιά πάνω από τη λίστα φιλτράρουν ανά είδος προβλήματος.')}<p class="hint">Ταξινομημένες από τις πιο σοβαρές. Φιλτράρισε ανά κατηγορία, τσέκαρε όσες θες και πάτα «Διόρθωσε αυτόματα», ή διόρθωσε μία-μία. Οι διορθώσεις αφορούν μόνο την παράγραφο με το πρόβλημα. Οι «ΕΛΕΓΧΟΣ» τις επαληθεύεις εσύ.</p>
    <div class="row" style="gap:6px;margin:6px 0">${chip('', 'Όλες', r.length)}${Object.keys(counts).sort((a, b) => counts[b] - counts[a]).map((c) => chip(c, c, counts[c])).join('')}</div>
    <div class="row" style="gap:8px;margin-bottom:4px"><button class="sec small" data-sel="1" style="flex:0 0 auto">Επιλογή εμφανιζόμενων</button><button class="sec small" data-sel="0" style="flex:0 0 auto">Καμία</button></div>
    ${shown.map(([x, i]) => { const sv = SEV[x.severity] || SEV.med; return `<div class="row" style="align-items:flex-start;gap:6px;margin:4px 0"><label class="chk" style="align-items:flex-start;flex:1"><input type="checkbox" data-r="${i}" ${x.on ? 'checked' : ''}><span>${sv[0]} <b>${esc(x.category)}</b> · ενότητα ${x.sectionIndex + 1}${x.quote ? ` · «${esc(x.quote)}»` : ''}<br><small>${esc(x.problem)} <i>→ ${esc(x.fix)}</i></small></span></label>${x.category === 'ΕΛΕΓΧΟΣ' ? '' : `<button class="sec small" data-fx="${i}" style="flex:0 0 auto" title="Διόρθωσε μόνο αυτό το σημείο">Διόρθωσε</button>`}</div>`; }).join('')}
    <button id="fixSel" class="ok small" style="margin-top:8px">Διόρθωσε αυτόματα όλα τα επιλεγμένα (μέχρι να μην βρίσκονται νέα)</button> <button class="sec small" id="reRev">🔍 Αυτόματος έλεγχος ξανά</button> <button class="sec small" id="op2">🔎 Δεύτερη γνώμη</button></div>`;
}
// Λίστα ελέγχου με βάση τους γενικούς κανόνες εργασίας
function rulesPanel() {
  const secs = S.sections.filter((s) => s.text); if (!secs.length) return '';
  const h = secs.map((s) => String(s.heading).toLowerCase()); const all = secs.map((s) => s.text).join('\n\n');
  const used = (S.sources || []).filter((x) => x.use).length; const lim = S.limits || {}; const w = secs.reduce((n, s) => n + wordCount(s.text), 0);
  const cits = [...all.matchAll(/\[(\d+)/g)].map((m) => +m[1]); const f = getFmt();
  const item = (ok, t, d) => `<div style="margin:3px 0">${ok === null ? '➖' : ok ? '✅' : '❌'} <b>${t}</b>${d ? ` <small style="color:#667">${d}</small>` : ''}</div>`;
  const hi = (S.review || []).filter((x) => x.severity === 'high').length;
  return `<details class="card"><summary>📋 Λίστα ελέγχου γενικών κανόνων εργασίας</summary>${info('Μια γρήγορη λίστα με όσα πρέπει να έχει κάθε εργασία (εισαγωγή, συμπεράσματα, πηγές, παραπομπές, έκταση κ.ά.). ✅ σημαίνει ότι ισχύει, ❌ ότι θέλει δουλειά, ➖ ότι δεν εφαρμόζεται ή δεν έχει ελεγχθεί ακόμα.')}
    ${item(h.some((x) => /εισαγωγ/.test(x)), 'Εισαγωγή')}${item(h.some((x) => /συμπερασμ|επίλογ/.test(x)), 'Συμπεράσματα')}
    ${item(used ? true : null, 'Βιβλιογραφία', used ? used + ' πηγές' : 'δεν υπάρχουν πηγές')}
    ${item(used ? cits.length > 0 && cits.every((n) => n >= 1 && n <= used) : null, 'Παραπομπές μέσα στο κείμενο', used ? 'όλες δείχνουν σε υπαρκτή πηγή' : '')}
    ${item(lim.maxWords || lim.minWords ? (!lim.maxWords || w <= lim.maxWords) && (!lim.minWords || w >= lim.minWords) : null, 'Έκταση', `${fmtNum(w)} λέξεις`)}
    ${item(!/\[\[ΕΛΕΓΧΟΣ/.test(all), 'Δεν μένουν σημεία για επαλήθευση')}
    ${item(S.review ? hi === 0 : null, 'Χωρίς σοβαρά προβλήματα ποιότητας', S.review ? '' : 'τρέξε τον έλεγχο')}
    ${item(S.coverage ? S.coverage.every((c) => c.status === 'ok') : null, 'Καλύπτονται οι οδηγίες του εκπαιδευτή')}
    ${item(true, 'Μορφοποίηση', `${esc(f.font)} ${f.size}pt, διάστιχο ${String(f.lineSpacing).replace('.', ',')}, ${f.pageNumbers ? 'με' : 'χωρίς'} αρίθμηση σελίδων`)}
    <p class="hint">Οι κανόνες εφαρμόζονται και στη συγγραφή και στον έλεγχο: θέμα, δομή, εισαγωγή/συμπεράσματα, παράγραφοι, ύφος, τεκμηρίωση, πηγές, δικά σου λόγια, μορφοποίηση, έκταση, γλώσσα.</p></details>`;
}
// Μικρό πτυσσόμενο σύμβολο πληροφοριών (ⓘ): πατάς και ανοίγει σύντομη εξήγηση
const info = (t) => `<details class="info"><summary title="Τι κάνει αυτό;">ⓘ</summary><span>${t}</span></details>`;
const paras = (t) => String(t || '').split(/\n\s*\n/).filter((x) => x.trim());
const MODES = [['human', 'Πιο ανθρώπινα'], ['differ', 'Διαφοροποίησε'], ['simple', 'Πιο απλά'], ['short', 'Πιο σύντομα'], ['example', 'Με παράδειγμα'], ['formal', 'Πιο επίσημα']];
// Χωρίζει έτοιμο κείμενο σε ενότητες από τις γραμμές που μοιάζουν με τίτλους
function splitDoc(text) {
  const lines = String(text).split('\n'); const secs = []; let cur = null; let buf = [];
  const isHead = (l, i) => { const t = l.trim(); if (!t || t.length > 90 || /[.;,:]$/.test(t) || /^[-•*|]/.test(t) || /^\d+[.)]\s+\S.*\.$/.test(t)) return false;
    if (/^#{1,3}\s+\S/.test(t) || /^(\d{1,2}(\.\d{1,2})*[.)]?|[IVX]+[.)])\s+\S/.test(t)) return true;
    const prevBlank = i === 0 || !lines[i - 1].trim(); const nextLong = (lines[i + 1] || '').trim() === '' && (lines[i + 2] || '').trim().length > 60;
    return prevBlank && nextLong && t.split(/\s+/).length <= 10; };
  const flush = () => { if (cur) { cur.text = buf.join('\n').replace(/\n{3,}/g, '\n\n').trim(); if (cur.text || secs.length === 0) secs.push(cur); } };
  lines.forEach((l, i) => { if (isHead(l, i)) { flush(); cur = { heading: l.trim().replace(/^#+\s*/, '').replace(/^(\d{1,2}(\.\d{1,2})*[.)]?|[IVX]+[.)])\s+/, ''), text: '' }; buf = []; } else { if (!cur) { cur = { heading: 'Κείμενο', text: '' }; buf = []; } buf.push(l); } });
  flush();
  return (secs.filter((s) => s.text).length ? secs.filter((s) => s.text) : [{ heading: 'Κείμενο', text: String(text).trim() }]).map((s) => ({ ...s, angle: 'auto' }));
}
async function differAll(mode = 'differ') {
  if (!confirm(mode === 'human' ? 'Θα ξαναγραφεί όλο το κείμενο με πιο φυσικό και απλό ύφος (το νόημα και οι πηγές μένουν ίδια). Μπορείς να το αναιρέσεις με «Αναίρεση». Να συνεχίσω;' : 'Θα ξαναγραφεί με διαφορετική διατύπωση όλο το κείμενο (το νόημα μένει ίδιο). Μπορείς να το αναιρέσεις με «Αναίρεση». Να συνεχίσω;')) return;
  try {
    pushUndo(); const jobs = [];
    S.sections.forEach((s, i) => paras(s.text).forEach((pt, k) => { if (!pt.trim().startsWith('|') && !/^#{2,4}\s/.test(pt)) jobs.push([i, k]); }));
    const store = S.sections.map((s) => paras(s.text)); let done = 0;
    await parallel(jobs, PAR, async ([i, k]) => {
      try { store[i][k] = await call('rewrite', { job: jobBase(), idx: i, text: store[i][k], mode }, `${mode === 'human' ? 'Κάνω το κείμενο πιο φυσικό' : 'Διαφοροποιώ το κείμενο'} (${++done}/${jobs.length})…`); } catch { done++; }
    });
    S.sections.forEach((s, i) => { s.text = store[i].join('\n\n'); });
    S.slides = []; S.speech = null; persist(); stepText(true); status('Το κείμενο διαφοροποιήθηκε. Διάβασέ το και πάτα «Αναίρεση» αν κάτι δεν σου αρέσει.');
  } catch (e) { showErr(e); }
}
/* ---------- Μορφοποίηση και επεξεργασία κειμένου ---------- */
// Οι προεπιλογές και οι γραμματοσειρές έρχονται από το lib/format.js (main) κατά την εκκίνηση
let FMT_DEF = { font: 'Arial', size: 12, lineSpacing: 1.5, align: 'justify', marginTop: 2.5, marginBottom: 2.5, marginLeft: 3, marginRight: 2.5, spaceAfter: 8, indent: 0, blackHeadings: false, pageNumbers: true, headerTitle: true };
let FMT_FONTS = ['Times New Roman', 'Arial', 'Calibri'];
let FMT_PAL = { navy: { name: 'Μπλε ναυτικό', accent: '1F3A5F' } };
let FMT_COV = { classic: { name: 'Κλασικό', desc: '' } };
const getFmt = () => ({ ...FMT_DEF, ...(S.format || {}) });
const wordCount = (t) => (String(t || '').replace(/\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, ' ').replace(/\s?\[\d+(?:\s*[,;–-]\s*\d+)*\]/g, ' ').replace(/[*#|]/g, ' ').match(/[\p{L}\p{N}]+/gu) || []).length;
const fmtNum = (n) => Number(n).toLocaleString('el-GR');

// Διαβάζει τη μορφοποίηση από τις οδηγίες του εκπαιδευτή και την εφαρμόζει (μία φορά ανά κείμενο οδηγιών, εκτός αν ζητηθεί ξανά)
async function formatCore(force) {
  const ins = String(S.instructions || '').trim();
  if (!ins) return null;
  if (!force && S.formatFor === ins) return null;
  const r = await call('format:fromInstructions', { instructions: S.instructions }, 'Διαβάζω τη μορφοποίηση από τις οδηγίες του εκπαιδευτή…');
  S.format = { ...getFmt(), ...r.format }; S.formatFor = ins; S.formatFound = r.found || []; S.limits = r.limits || {};
  persist();
  return r;
}

// Αναίρεση αλλαγών στο κείμενο (τελευταίες 30)
const undoStack = [];
function pushUndo() { undoStack.push(JSON.stringify(S.sections.map((s) => s.text || ''))); if (undoStack.length > 30) undoStack.shift(); }
function undo() {
  const last = undoStack.pop();
  if (!last) return status('Δεν υπάρχει κάτι να αναιρεθεί.');
  const t = JSON.parse(last);
  S.sections.forEach((s, i) => { if (t[i] !== undefined) s.text = t[i]; });
  S.slides = []; S.speech = null; persist(); stepText(true); status('Αναιρέθηκε η τελευταία αλλαγή.');
}

// Ζωντανή προεπισκόπηση: τα πεδία κειμένου παίρνουν γραμματοσειρά, μέγεθος, διάστιχο, στοίχιση και πλάτος σελίδας του Word
function applyPreview() {
  let el = document.getElementById('fmtStyle');
  if (!el) { el = document.createElement('style'); el.id = 'fmtStyle'; document.head.appendChild(el); }
  const f = getFmt();
  el.textContent = `textarea.para{font-family:"${String(f.font).replace(/["\\]/g, '')}",serif;font-size:${(f.size * 4 / 3).toFixed(1)}px;line-height:${f.lineSpacing};text-align:${f.align === 'justify' ? 'justify' : 'left'};width:min(100%,${Math.max(8, 21 - f.marginLeft - f.marginRight).toFixed(1)}cm)}`;
}

function counterHtml() {
  const f = getFmt(), lim = S.limits || {};
  const w = S.sections.reduce((n, s) => n + wordCount(s.text), 0);
  const pg = Math.max(1, Math.round(w / (330 * Math.pow(12 / f.size, 2) * (1.5 / f.lineSpacing))));
  let cls = 'card', note = '';
  if (lim.maxWords && w > lim.maxWords) { cls = 'err'; note = ` — ξεπερνά το όριο των ${fmtNum(lim.maxWords)} λέξεων κατά ${fmtNum(w - lim.maxWords)}`; }
  else if (lim.minWords && w < lim.minWords) { cls = 'warn'; note = ` — λείπουν ${fmtNum(lim.minWords - w)} λέξεις για το ελάχιστο των ${fmtNum(lim.minWords)}`; }
  else if (lim.maxWords) note = ` — εντός ορίου (μέχρι ${fmtNum(lim.maxWords)})`;
  return `<div class="${cls}" id="wcBox" style="margin:0">📏 <b>${fmtNum(w)} λέξεις</b> · περίπου ${pg} ${pg === 1 ? 'σελίδα' : 'σελίδες'} στο Word${note} ${info('Μετράει πόσες λέξεις έχει όλη η εργασία και πόσες σελίδες θα βγουν στο Word με τη μορφοποίηση που έχεις διαλέξει. Αν ο εκπαιδευτής έδωσε όριο λέξεων, σε προειδοποιεί όταν το ξεπερνάς ή υπολείπεσαι.')}</div>`;
}
function updateCounter() {
  const b = $('#wcBox'); if (b) b.outerHTML = counterHtml();
  S.sections.forEach((s, i) => { const el = view.querySelector(`[data-wc="${i}"]`); if (el) el.textContent = `${fmtNum(wordCount(s.text))} λέξεις`; });
}

function formatPanel() {
  const f = getFmt(); const found = S.formatFound || []; const hasIns = String(S.instructions || '').trim();
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`;
  const fonts = FMT_FONTS.includes(f.font) ? FMT_FONTS : [f.font, ...FMT_FONTS];
  const lines = [[1, 'Μονό'], [1.15, '1,15'], [1.5, '1,5'], [2, 'Διπλό']]; if (!lines.some(([v]) => v === f.lineSpacing)) lines.push([f.lineSpacing, String(f.lineSpacing).replace('.', ',')]);
  const num = (id, v, min, max, step) => `<input type="number" id="${id}" value="${v}" min="${min}" max="${max}" step="${step}">`;
  const col = (label, inner) => `<div style="min-width:110px"><label>${label}</label>${inner}</div>`;
  return `<details class="card" id="fmtCard" open><summary>📐 Μορφοποίηση εγγράφου (Word)</summary>
    <p class="hint">${info('Εδώ ορίζεις πώς θα φαίνεται το έγγραφο Word: γραμματοσειρά, μέγεθος γραμμάτων, απόσταση μεταξύ γραμμών (διάστιχο), στοίχιση και κενά στις άκρες της σελίδας (περιθώρια). Ό,τι αλλάζεις φαίνεται αμέσως στο κείμενο παρακάτω και μπαίνει στο αρχείο Word. Αν ο εκπαιδευτής έχει δώσει οδηγίες, τις διαβάζει το πρόγραμμα μόνο του.')} ${found.length ? '✅ Από τις οδηγίες του εκπαιδευτή διάβασα: <b>' + esc(found.join(' · ')) + '</b>.' : hasIns ? 'Στις οδηγίες δεν βρήκα ρητή μορφοποίηση· ισχύουν οι προεπιλογές.' : 'Δεν έχεις βάλει οδηγίες εκπαιδευτή· ισχύουν οι προεπιλογές.'} Ό,τι αλλάξεις εδώ φαίνεται στο κείμενο παρακάτω και εφαρμόζεται στο αρχείο Word.</p>
    <div class="row">${col('Γραμματοσειρά', `<select id="fFont">${fonts.map((x) => opt(x, x, f.font)).join('')}</select>`)}
      ${col('Μέγεθος (pt)', num('fSize', f.size, 8, 20, 1))}
      ${col('Διάστιχο', `<select id="fLine">${lines.map(([v, l]) => opt(v, l, f.lineSpacing)).join('')}</select>`)}
      ${col('Στοίχιση', `<select id="fAlign">${opt('justify', 'Πλήρης', f.align)}${opt('left', 'Αριστερή', f.align)}</select>`)}</div>
    <div class="row">${col('Περιθώριο άνω (εκ.)', num('fMT', f.marginTop, 0.5, 6, 0.1))}${col('Περιθώριο κάτω (εκ.)', num('fMB', f.marginBottom, 0.5, 6, 0.1))}${col('Περιθώριο αριστερά (εκ.)', num('fML', f.marginLeft, 0.5, 6, 0.1))}${col('Περιθώριο δεξιά (εκ.)', num('fMR', f.marginRight, 0.5, 6, 0.1))}</div>
    <div class="row">${col('Κενό μετά την παράγραφο (pt)', num('fSA', f.spaceAfter, 0, 24, 1))}${col('Εσοχή πρώτης γραμμής (εκ.)', num('fInd', f.indent, 0, 3, 0.25))}</div>
    <label class="chk"><input type="checkbox" id="fPN" ${f.pageNumbers ? 'checked' : ''}> Αρίθμηση σελίδων στο τέλος κάθε σελίδας</label>
    <label class="chk"><input type="checkbox" id="fHT" ${f.headerTitle ? 'checked' : ''}> Τίτλος της εργασίας στην κεφαλίδα</label>
    ${designCard()}
    <details style="margin-top:6px"><summary>Οδηγίες του εκπαιδευτή (άλλαξέ τες ή πρόσθεσε)</summary><textarea id="fIns" placeholder="π.χ. Πλήρης στοίχιση, 1.5 διάστιχο, Times New Roman, έκταση μέχρι 2.000 λέξεις">${esc(S.instructions)}</textarea></details>
    <div class="row" style="margin-top:8px;gap:8px"><button class="sec small" id="fRead" style="flex:0 0 auto">📖 Διάβασε τη μορφοποίηση από τις οδηγίες</button><button class="sec small" id="fReset" style="flex:0 0 auto">↺ Προεπιλογές</button></div>
  </details>`;
}
function bindFormat() {
  const setF = (k, v) => { S.format = { ...getFmt(), [k]: v }; persist(); applyPreview(); updateCounter(); };
  const nums = { fSize: 'size', fMT: 'marginTop', fMB: 'marginBottom', fML: 'marginLeft', fMR: 'marginRight', fSA: 'spaceAfter', fInd: 'indent' };
  Object.entries(nums).forEach(([id, k]) => { const el = $('#' + id); if (el) el.oninput = () => { const v = parseFloat(String(el.value).replace(',', '.')); if (Number.isFinite(v)) setF(k, v); }; });
  [['fFont', 'font', String], ['fLine', 'lineSpacing', Number], ['fAlign', 'align', String]].forEach(([id, k, cast]) => { const el = $('#' + id); if (el) el.onchange = () => setF(k, cast(el.value)); });
  bindDesign();
  [['fPN', 'pageNumbers'], ['fHT', 'headerTitle']].forEach(([id, k]) => { const el = $('#' + id); if (el) el.onchange = () => setF(k, el.checked); });
  const ins = $('#fIns'); if (ins) ins.oninput = () => { S.instructions = ins.value; persist(); };
  $('#fRead').onclick = async () => {
    if (!String(S.instructions || '').trim()) return showErr(new Error('Δεν υπάρχουν οδηγίες εκπαιδευτή. Γράψε τις στο πεδίο «Οδηγίες του εκπαιδευτή» εδώ πάνω ή στο βήμα 1.'));
    try { const r = await formatCore(true); stepText(true); status(r && r.found.length ? 'Εφαρμόστηκε: ' + r.found.join(' · ') : 'Δεν βρήκα ρητή μορφοποίηση στις οδηγίες.'); } catch (e) { showErr(e); }
  };
  $('#fReset').onclick = () => { S.format = null; S.formatFound = []; S.formatFor = String(S.instructions || '').trim(); persist(); stepText(true); status('Επαναφέρθηκαν οι προεπιλεγμένες ρυθμίσεις μορφοποίησης.'); };
}

// Εργαλεία επεξεργασίας κειμένου
function wrapSel(ta, mark) {
  if (!ta) return;
  pushUndo();
  const v = ta.value; let s = ta.selectionStart, e = ta.selectionEnd;
  if (s === e) {
    const isW = (c) => /[\p{L}\p{N}_-]/u.test(c || '');
    while (s > 0 && isW(v[s - 1])) s--;
    while (e < v.length && isW(v[e])) e++;
    if (s === e) { undoStack.pop(); return status('Επίλεξε πρώτα (με το ποντίκι) τις λέξεις που θέλεις, ή βάλε τον δρομέα μέσα σε μια λέξη.'); }
  } else { while (s < e && /\s/.test(v[s])) s++; while (e > s && /\s/.test(v[e - 1])) e--; }
  const m = mark.length;
  const around = v.slice(s - m, s) === mark && v.slice(e, e + m) === mark && (m === 2 || (v[s - 2] !== '*' && v[e + 1] !== '*'));
  let out, cs, ce;
  if (around) { out = v.slice(0, s - m) + v.slice(s, e) + v.slice(e + m); cs = s - m; ce = e - m; }
  else { out = v.slice(0, s) + mark + v.slice(s, e) + mark + v.slice(e); cs = s + m; ce = e + m; }
  ta.value = out; ta.setSelectionRange(cs, ce); ta.dispatchEvent(new Event('input')); ta.focus();
}
function toggleHeading(p) {
  const lines = p.split('\n'); const isH = /^#{2,4}\s/.test(lines[0]);
  lines[0] = isH ? lines[0].replace(/^#{2,4}\s+/, '') : '## ' + lines[0].replace(/^([-•*]|\d{1,2}[.)])\s+/, '');
  return lines.join('\n');
}
function toggleList(p, ordered) {
  const lines = p.split('\n').filter((l) => l.trim()); const bul = /^\s*[-•*]\s+/, num = /^\s*\d{1,2}[.)]\s+/, re = ordered ? num : bul;
  if (lines.every((l) => re.test(l))) return lines.map((l) => l.replace(re, '')).join('\n');
  return lines.map((l, n) => (ordered ? `${n + 1}. ` : '- ') + l.replace(bul, '').replace(num, '').replace(/^#{2,4}\s+/, '')).join('\n');
}
function toolbar(i, k, isTable) {
  const b = (act, label, title) => `<button class="sec small" data-tool="${i}:${k}:${act}" title="${title}" style="flex:0 0 auto">${label}</button>`;
  return `<div class="tb">${isTable ? '' : b('b', '<b>B</b>', 'Έντονα: επίλεξε λέξεις και πάτα') + b('i', '<i>I</i>', 'Πλάγια: επίλεξε λέξεις και πάτα') + b('h', 'Υπότιτλος', 'Κάνε την παράγραφο υπότιτλο (ξανά για να γυρίσει)') + b('ul', '• Κουκκίδες', 'Κάνε τις γραμμές κουκκίδες') + b('ol', '1. Αρίθμηση', 'Κάνε τις γραμμές αριθμημένη λίστα')}<span style="flex:1"></span>${b('up', '↑', 'Μετακίνηση πάνω') + b('dn', '↓', 'Μετακίνηση κάτω') + b('del', '✕', 'Διαγραφή παραγράφου (υπάρχει «Αναίρεση»)')}</div>`;
}
function findReplaceCard() {
  return `<details class="card"><summary>🔎 Βρες και αντικατάστησε σε όλο το κείμενο</summary>${info('Γράφεις μια λέξη ή φράση και τι θέλεις να γίνει στη θέση της, και αλλάζει παντού στην εργασία με ένα πάτημα. Χρήσιμο π.χ. αν έχεις γράψει λάθος ένα όνομα. Αν κάτι δεν σου αρέσει, το «Αναίρεση» το γυρίζει πίσω.')}
    <div class="row" style="align-items:end"><div><label>Βρες</label><input type="text" id="frFind"></div><div><label>Αντικατάστησε με</label><input type="text" id="frRep"></div><button class="sec" id="frGo" style="flex:0 0 auto">Αντικατάσταση όλων</button></div>
    <label class="chk"><input type="checkbox" id="frCase"> Να ξεχωρίζουν κεφαλαία και πεζά</label></details>`;
}

function stepText(keepScroll) {
  const y = view.scrollTop;
  renderNav(); applyPreview();
  const marks = S.sections.reduce((n, s) => n + ((s.text || '').match(/\[\[ΕΛΕΓΧΟΣ/g) || []).length, 0);
  view.innerHTML = `<h1>Κείμενο</h1><p class="hint">Διάβασε κάθε παράγραφο και διόρθωσέ την όπως θες: γράψε μέσα της, κάνε λέξεις <b>έντονες</b> ή <i>πλάγιες</i>, μετακίνησέ τη, ή ζήτα να ξαναγραφτεί πιο απλά, πιο σύντομα, με παράδειγμα ή πιο επίσημα. Τα σημεία <b>[[ΕΛΕΓΧΟΣ: …]]</b> θέλουν δική σου επαλήθευση· στο Word βγαίνουν κίτρινα.</p>
   ${formatPanel()}
   <div class="row" style="align-items:center;gap:10px"><div style="flex:1;min-width:260px">${counterHtml()}</div>${info('Το «Κάνε όλο το κείμενο πιο ανθρώπινο» ξαναγράφει το κείμενο πιο φυσικά και απλά, χωρίς μηχανικές φράσεις και με ποικιλία στο ρυθμό· τα νοήματα και οι πηγές μένουν ίδια. Το κουμπί «Διαφοροποίησε» ξαναγράφει κάθε παράγραφο με άλλες λέξεις και άλλη σειρά, κρατώντας το ίδιο νόημα, ώστε να μη μοιάζει με το αρχικό κείμενο. Το «Αναίρεση» γυρίζει την τελευταία αλλαγή που έκανες στο κείμενο (μέχρι 30 φορές).')}<button class="sec small" id="humanBtn" style="flex:0 0 auto">🧑 Κάνε όλο το κείμενο πιο ανθρώπινο</button><button class="sec small" id="differBtn" style="flex:0 0 auto">🔀 Διαφοροποίησε όλο το κείμενο</button><button class="sec small" id="undoBtn" style="flex:0 0 auto">↶ Αναίρεση</button></div>
   ${marks ? `<div class="warn">⚠ ${marks} σημεία περιμένουν έλεγχο.</div>` : ''}
   ${repeatPanel()}
   ${S.review ? reviewPanel() : ''}
   ${rulesPanel()}
   ${coveragePanel()}
   ${gradePanel()}
   ${findReplaceCard()}
   ${S.sections.map((s, i) => `<div class="card"><b>${i + 1}. ${esc(s.heading)}</b> <small data-wc="${i}" style="color:#667">${fmtNum(wordCount(s.text))} λέξεις</small> ${info('Κάθε παράγραφος της ενότητας έχει δικό της πλαίσιο που μπορείς να γράψεις μέσα. Πάνω της υπάρχουν εργαλεία: <b>B</b> κάνει έντονες τις λέξεις που επέλεξες, <i>I</i> πλάγιες, «Υπότιτλος» κάνει την παράγραφο τίτλο, «Κουκκίδες» και «Αρίθμηση» φτιάχνουν λίστα, τα βέλη ↑ ↓ τη μετακινούν και το ✕ τη σβήνει. Από κάτω υπάρχουν κουμπιά που την ξαναγράφουν: «Διαφοροποίησε» με άλλα λόγια, «Πιο απλά», «Πιο σύντομα», «Με παράδειγμα», «Πιο επίσημα».')}
     ${s.text ? paras(s.text).map((pt, k) => { const tbl = pt.trim().startsWith('|'); return `${toolbar(i, k, tbl)}<textarea class="para" data-t="${i}" data-k="${k}" style="margin-top:4px;min-height:60px">${esc(pt)}</textarea>${tbl ? '' : `<div class="row" style="gap:6px;margin-top:2px">${MODES.map(([m, l]) => `<button class="sec small" data-rw="${i}:${k}:${m}" style="flex:0 0 auto">${l}</button>`).join('')}<button class="sec small" data-cont="${i}:${k}" style="flex:0 0 auto" title="Προτείνει τις επόμενες 1-2 προτάσεις· εσύ αποφασίζεις">➕ Συνέχισε</button></div><div id="cs${i}_${k}"></div>`}`; }).join('')
       + `<div class="row" style="margin-top:10px;align-items:flex-end"><div style="flex:1"><textarea class="para" id="np${i}" placeholder="Πρόσθεσε εδώ νέα παράγραφο στο τέλος της ενότητας…" style="min-height:44px"></textarea></div>${info('Γράψε εδώ ένα νέο κομμάτι κειμένου και πάτα το κουμπί: προστίθεται στο τέλος αυτής της ενότητας.')}<button class="sec small" data-np="${i}" style="flex:0 0 auto">＋ Πρόσθεσε παράγραφο</button></div>`
       + `<div class="row" style="margin-top:8px;align-items:center"><select data-ang="${i}" style="flex:0 0 auto">${ANGLES.map(([v, l]) => `<option value="${v}" ${s.angle === v ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="sec small" data-re="${i}" style="flex:0 0 auto">↻ Ξανάγραψε όλη την ενότητα</button>${info('Η λίστα αριστερά διαλέγει από ποια οπτική θα γραφτεί η ενότητα (π.χ. πρακτική, θεωρητική). Το κουμπί «Ξανάγραψε όλη την ενότητα» την γράφει από την αρχή· το «Αναίρεση» την επαναφέρει αν δεν σου αρέσει.')}</div>` : '<p class="hint">Γράφεται…</p>'}</div>`).join('')}`;
  const grow = (el) => { el.style.height = 'auto'; el.style.height = Math.max(60, el.scrollHeight + 4) + 'px'; };
  bindFormat();
  $('#undoBtn').onclick = undo;
  $('#differBtn').onclick = () => differAll('differ'); $('#humanBtn').onclick = () => differAll('human');
  view.querySelectorAll('[data-t]').forEach((el) => { grow(el); el.oninput = () => {
    grow(el); const i = +el.dataset.t; const ps = paras(S.sections[i].text); ps[+el.dataset.k] = el.value; S.sections[i].text = ps.join('\n\n'); S.slides = []; S.speech = null; persist(); updateCounter(); }; });
  view.querySelectorAll('[data-tool]').forEach((b) => b.onclick = () => {
    const [si, pk, act] = b.dataset.tool.split(':'); const i = +si, k = +pk;
    if (act === 'b' || act === 'i') return wrapSel(view.querySelector(`textarea[data-t="${i}"][data-k="${k}"]`), act === 'b' ? '**' : '*');
    pushUndo(); const ps = paras(S.sections[i].text);
    if (act === 'up' && k > 0) [ps[k - 1], ps[k]] = [ps[k], ps[k - 1]];
    else if (act === 'dn' && k < ps.length - 1) [ps[k + 1], ps[k]] = [ps[k], ps[k + 1]];
    else if (act === 'del') ps.splice(k, 1);
    else if (act === 'h') ps[k] = toggleHeading(ps[k]);
    else if (act === 'ul') ps[k] = toggleList(ps[k], false);
    else if (act === 'ol') ps[k] = toggleList(ps[k], true);
    S.sections[i].text = ps.join('\n\n'); S.slides = []; S.speech = null; persist(); stepText(true);
  });
  view.querySelectorAll('[data-np]').forEach((b) => b.onclick = () => {
    const i = +b.dataset.np, v = ($('#np' + i).value || '').trim(); if (!v) return status('Γράψε πρώτα το κείμενο της νέας παραγράφου.');
    pushUndo(); S.sections[i].text = (String(S.sections[i].text || '').trim() ? S.sections[i].text.trim() + '\n\n' : '') + v; S.slides = []; S.speech = null; persist(); stepText(true);
  });
  $('#frGo').onclick = () => {
    const a = $('#frFind').value; if (!a) return status('Γράψε τι να βρω.');
    const re = new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $('#frCase').checked ? 'g' : 'gi');
    const count = S.sections.reduce((n, s) => n + ((s.text || '').match(re) || []).length, 0);
    if (!count) return status('Δεν βρέθηκε «' + a + '» στο κείμενο.');
    pushUndo(); const b = $('#frRep').value;
    S.sections.forEach((s) => { s.text = (s.text || '').replace(re, () => b); });
    S.slides = []; S.speech = null; persist(); stepText(true); status(`Αντικαταστάθηκαν ${count} σημεία.`);
  };
  view.querySelectorAll('[data-rw]').forEach((b) => b.onclick = async () => {
    const [i, k, mode] = b.dataset.rw.split(':'); const ps = paras(S.sections[+i].text);
    try { const nt = await call('rewrite', { job: jobBase(), idx: +i, text: ps[+k], mode }, 'Ξαναγράφω την παράγραφο…'); pushUndo(); ps[+k] = nt; S.sections[+i].text = ps.join('\n\n'); S.slides = []; S.speech = null; persist(); stepText(true); } catch (e) { showErr(e); }
  });
  view.querySelectorAll('[data-cont]').forEach((b) => b.onclick = async () => {
    const [i, k] = b.dataset.cont.split(':').map(Number); const box = $(`#cs${i}_${k}`); const ps = paras(S.sections[i].text);
    try {
      const t = await call('text:continue', { job: jobBase(), idx: i, text: ps[k] }, 'Σκέφτομαι πώς συνεχίζεται η παράγραφος…');
      box.innerHTML = `<div class="sugg">💡 <b>Πρόταση συνέχειας:</b> <i>${esc(t)}</i><div class="row" style="gap:6px;margin-top:6px"><button class="small" data-sa="1">✓ Πρόσθεσέ το</button><button class="sec small" data-sa="0">✕ Όχι</button><button class="sec small" data-sa="2">↻ Άλλη</button></div></div>`;
      box.querySelector('[data-sa="1"]').onclick = () => { pushUndo(); histSrc = 'πρόταση συνέχειας'; const q = paras(S.sections[i].text); q[k] = q[k].replace(/\s+$/, '') + ' ' + t; S.sections[i].text = q.join('\n\n'); S.slides = []; S.speech = null; persist(); stepText(true); };
      box.querySelector('[data-sa="0"]').onclick = () => { box.innerHTML = ''; };
      box.querySelector('[data-sa="2"]').onclick = () => b.click();
    } catch (e) { showErr(e); }
  });
  view.querySelectorAll('[data-ang]').forEach((el) => el.onchange = () => { S.sections[+el.dataset.ang].angle = el.value; persist(); });
  view.querySelectorAll('[data-r]').forEach((c) => c.onchange = () => { S.review[+c.dataset.r].on = c.checked; persist(); });
  view.querySelectorAll('[data-fl]').forEach((b) => b.onclick = () => { S.revFilter = b.dataset.fl || null; persist(); stepText(true); });
  view.querySelectorAll('[data-sel]').forEach((b) => b.onclick = () => { const on = b.dataset.sel === '1'; S.review.forEach((x) => { if (!S.revFilter || x.category === S.revFilter) x.on = on; }); persist(); stepText(true); });
  view.querySelectorAll('[data-fx]').forEach((b) => b.onclick = async () => {
    const x = S.review[+b.dataset.fx]; if (!x) return;
    try { pushUndo(); S.sections[x.sectionIndex].text = await call('fixSection', { job: jobBase(), idx: x.sectionIndex, fixes: [x] }, `Διορθώνω το σημείο (ενότητα ${x.sectionIndex + 1})…`);
      S.review.splice(+b.dataset.fx, 1); S.slides = []; S.speech = null; persist(); stepText(true); status('Διορθώθηκε το σημείο. Πάτα «Αυτόματος έλεγχος ξανά» για νέο έλεγχο.'); } catch (e) { showErr(e); }
  });
  if ($('#fixSel')) $('#fixSel').onclick = fixSelected;
  if ($('#repLvl')) $('#repLvl').onchange = (e) => { S.repeatLevel = e.target.value; persist(); };
  if ($('#polMode')) $('#polMode').onchange = (e) => { S.polishMode = e.target.value; persist(); };
  if ($('#reRev')) $('#reRev').onclick = async () => { await polish(); };
  if ($('#op2')) $('#op2').onclick = secondOpinion;
  if ($('#gradeRun')) $('#gradeRun').onclick = gradeRun;
  if ($('#gradeFixAll')) $('#gradeFixAll').onclick = () => gradeFix(S.grade.improvements.filter((x) => x.section !== null));
  view.querySelectorAll('[data-gfix]').forEach((b) => b.onclick = () => gradeFix([S.grade.improvements[+b.dataset.gfix]]));
  if ($('#covRead')) $('#covRead').onclick = recheckInstructions;
  if ($('#covFix')) $('#covFix').onclick = fixCoverage;
  if ($('#covIns')) $('#covIns').oninput = () => { S.instructions = $('#covIns').value; persist(); };
  if ($('#reCov')) $('#reCov').onclick = async () => { try { S.coverage = await call('coverage', jobBase(), 'Έλεγχος κάλυψης των οδηγιών του εκπαιδευτή…'); persist(); stepText(true); } catch (e) { showErr(e); } };
  view.querySelectorAll('[data-re]').forEach((b) => b.onclick = async () => { try { pushUndo(); await writeSection(+b.dataset.re); stepText(); } catch (e) { showErr(e); } });
  bar(true, 'Φωτογραφίες →', () => {
    if (S.sections.some((s) => !s.text)) return showErr(new Error('Περίμενε να γραφτούν όλες οι ενότητες.'));
    go(4);
  });
  if (keepScroll) view.scrollTop = y;
}

/* ---------- Βήμα 5: Φωτογραφίες ---------- */
const imgCache = {};
const isEdge = (s) => /^\s*(εισαγωγ|συμπερασμ)/i.test(s.heading || '');
function queriesOf(s) { return [s.imageQuery, s.imageQuery2].map((x) => (x || '').trim()).filter(Boolean); }
async function searchFor(i) {
  const q = queriesOf(S.sections[i]); if (!q.length) return [];
  const r = await call('images:search', { queries: q }, `Αναζητώ φωτογραφίες για την ενότητα ${i + 1}…`);
  imgCache[i] = r; return r;
}
async function makeDiagram(i) {
  const d = await call('diagram', { job: jobBase(), idx: i }, `Φτιάχνω σχεδιάγραμμα για την ενότητα ${i + 1}…`);
  S.chosenImages[i] = d; persist(); return d;
}
// Αυτόματη επιλογή: αναζήτηση σε όλες τις ενότητες, επιλογή ~μία ανά δύο σελίδες, σχεδιαγράμματα όπου δεν βρέθηκε φωτογραφία
async function autoImages() {
  const el = S.sections.map((s, i) => i).filter((i) => !isEdge(S.sections[i]));
  for (const i of el) { if (!imgCache[i] && queriesOf(S.sections[i]).length) { try { await searchFor(i); } catch {} } }
  const have = el.filter((i) => (imgCache[i] || []).length && !S.chosenImages[i]);
  const K = Math.max(2, Math.ceil(S.pages / 2)) - Object.keys(S.chosenImages).length;
  const picks = K >= have.length ? have : Array.from({ length: Math.max(0, K) }, (_, k) => have[Math.floor((k * have.length) / K)]);
  picks.forEach((i) => { S.chosenImages[i] = imgCache[i][0]; });
  let nd = 0;
  for (const i of el) {
    if (nd >= 2 || S.chosenImages[i] || !S.sections[i].diagramIdea) continue;
    if (Object.keys(S.chosenImages).length >= Math.max(2, Math.ceil(S.pages / 2))) break;
    try { await makeDiagram(i); nd++; } catch {}
  }
  persist();
}
function stepImages() {
  const sel = Object.keys(S.chosenImages).length;
  view.innerHTML = `<h1>Φωτογραφίες και σχεδιαγράμματα</h1><p class="hint">Διάλεξα αυτόματα ${sel ? sel + ' εικόνες' : 'εικόνες όπου βρέθηκαν'}: ελεύθερες φωτογραφίες (Wikimedia Commons, Openverse) με δημιουργό και άδεια. Έλεγξέ τες· πάτα σε μια εικόνα για να την αλλάξεις ή να την αφαιρέσεις. Το «✨ Σχεδιάγραμμα» φτιάχνει απλό διάγραμμα από το κείμενο της ενότητας (έλεγξέ το πριν το κρατήσεις). Με το «📁 Από τον υπολογιστή» βάζεις δική σου φωτογραφία σε όποια ενότητα θέλεις.</p>
  <button class="sec" id="autoImg">🔄 Αυτόματη επιλογή ξανά</button>
  ${S.sections.map((s, i) => `<div class="card"><b>${i + 1}. ${esc(s.heading)}</b>
    <div id="cur${i}"></div>
    <div class="row" style="margin-top:6px"><input type="text" data-q="${i}" value="${esc(s.imageQuery)}" placeholder="όρος αναζήτησης (αγγλικά βρίσκουν περισσότερα)"><button class="sec" data-s="${i}" style="flex:0 0 auto">Αναζήτηση</button><button class="sec" data-d="${i}" style="flex:0 0 auto">✨ Σχεδιάγραμμα</button><button class="sec" data-own="${i}" style="flex:0 0 auto">📁 Από τον υπολογιστή</button></div>
    <div class="grid" id="g${i}"></div></div>`).join('')}`;
  view.querySelectorAll('[data-q]').forEach((el) => el.oninput = () => { S.sections[+el.dataset.q].imageQuery = el.value; delete imgCache[+el.dataset.q]; persist(); });
  view.querySelectorAll('[data-s]').forEach((b) => b.onclick = async () => { const i = +b.dataset.s; try { const r = await searchFor(i); drawGrid(i, r); if (!r.length) status('Δεν βρέθηκαν φωτογραφίες· δοκίμασε άλλον όρο.'); } catch (e) { showErr(e); } });
  view.querySelectorAll('[data-d]').forEach((b) => b.onclick = async () => { const i = +b.dataset.d; try { await makeDiagram(i); drawCur(i); } catch (e) { showErr(e); } });
  view.querySelectorAll('[data-own]').forEach((b) => b.onclick = async () => { const i = +b.dataset.own; try { const im = await call('image:pick', {}, 'Φορτώνω τη φωτογραφία…'); if (!im) return; S.chosenImages[i] = im; persist(); drawCur(i); if (imgCache[i]) drawGrid(i, imgCache[i]); } catch (e) { showErr(e); } });
  $('#autoImg').onclick = async () => { S.chosenImages = Object.fromEntries(Object.entries(S.chosenImages).filter(([, c]) => c.kind === 'own')); Object.keys(imgCache).forEach((k) => delete imgCache[k]); try { await autoImages(); stepImages(); } catch (e) { showErr(e); } };
  S.sections.forEach((s, i) => { drawCur(i); if (imgCache[i]) drawGrid(i, imgCache[i]); });
  bar(true, 'Τελευταίο βήμα →', () => go(5));
  if (!S.imagesAuto) { S.imagesAuto = true; persist(); autoImages().then(() => { if (S.step === 4) stepImages(); }).catch((e) => showErr(e)); }
}
function drawCur(i) {
  const c = S.chosenImages[i], box = $('#cur' + i); if (!box) return;
  box.innerHTML = c ? `<div class="row" style="align-items:center;margin-top:6px"><img src="${esc(c.dataUrl || c.thumb)}" alt="" style="max-height:110px;max-width:190px;flex:0 0 auto;border-radius:6px"><small style="flex:1">✅ ${c.kind === 'diagram' ? 'Σχεδιάγραμμα (δικό σου, φτιάχτηκε από το κείμενο)' : c.kind === 'own' ? '📁 Δική σου φωτογραφία: ' + esc(c.title) : esc(c.title) + '<br>' + esc(c.author) + ' · ' + esc(c.license) + ' · ' + esc(c.src || '')}</small><button class="sec small" data-rm="${i}" style="flex:0 0 auto">Αφαίρεση</button></div>` : '';
  const rm = box.querySelector('[data-rm]'); if (rm) rm.onclick = () => { delete S.chosenImages[i]; persist(); drawCur(i); if (imgCache[i]) drawGrid(i, imgCache[i]); };
}
function drawGrid(i, list) {
  const g = $('#g' + i); if (!g) return;
  const sel = S.chosenImages[i];
  g.innerHTML = list.map((im, k) => `<div class="img ${sel && sel.id === im.id ? 'sel' : ''}" data-k="${k}"><img src="${esc(im.thumb)}" alt=""><div>${esc(im.title.slice(0, 40))}</div><div>${esc(im.author.slice(0, 30))} · ${esc(im.license)}</div></div>`).join('');
  g.querySelectorAll('.img').forEach((el) => el.onclick = () => {
    const im = list[+el.dataset.k];
    if (S.chosenImages[i] && S.chosenImages[i].id === im.id) delete S.chosenImages[i]; else S.chosenImages[i] = im;
    persist(); drawCur(i); drawGrid(i, list);
  });
}

/* ---------- Αυτόματη λειτουργία ---------- */
const AUTO = ['Έρευνα σε επιστημονικές βάσεις και στο ίντερνετ', 'Περίγραμμα', 'Κείμενο', 'Έλεγχος ποιότητας', 'Φωτογραφίες και σχεδιαγράμματα'];
let stageT0 = 0;
function autoView(done, failed) {
  if (typeof inBatch !== 'undefined' && inBatch) return;
  renderNav();
  let eta = '';
  if (done === 2 && S.sections.length) {
    const w = S.sections.filter((s) => s.text).length;
    if (w > 0) { const per = (Date.now() - stageT0) / w; const left = Math.round(per * (S.sections.length - w) / 1000); eta = ` — υπόλοιπος χρόνος περίπου ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; }
  }
  if (done === 2 && !stageT0) stageT0 = Date.now();
  view.innerHTML = `<h1>Δουλεύω για την εργασία σου…</h1><p class="hint">Στάδιο ${Math.min(done + 1, AUTO.length)} από ${AUTO.length}${eta}. Μπορείς να αφήσεις το παράθυρο ανοιχτό· κάτω φαίνεται αναλυτικά τι κάνω.</p>
    <div class="card">${AUTO.map((t, i) => `<div style="margin:8px 0;font-size:18px">${i < done ? '✅' : i === done ? (failed ? '❌' : '⏳') : '◻️'} ${t}${i === 2 && i === done && S.sections.length ? ' <small>(' + S.sections.filter((s) => s.text).length + '/' + S.sections.length + ')</small>' : ''}</div>`).join('')}</div>`;
}
function pvForceShow() { document.body.classList.remove('nosplit'); pvPrev = null; pvSchedule(); }
// Διαβάζει αυτόματα τις οδηγίες (σελίδες, μορφοποίηση) αν δεν το έχει κάνει ο χρήστης
async function autoBrief() {
  if (!String(S.instructions || '').trim() || (S.briefSummary || []).length) return;
  try { const r = await call('brief:extract', { text: S.instructions }, 'Διαβάζω τις οδηγίες του εκπαιδευτή…'); applyBrief({ ...r, instructions: S.instructions }); persist(); } catch {}
}
async function autoRun() {
  let stage = 0; inAuto = true; pvForceShow();
  try {
    S.notes = ''; S.sources = []; S.maxStep = 0; S.imagesAuto = true;
    autoView(0); await autoBrief(); await researchCore(); persist();
    stage = 1; autoView(1); await outlineCore(); try { await formatCore(); } catch {}
    stage = 2; stageT0 = 0; autoView(2);
    await parallel(S.sections.map((_, i) => i), PAR, async (i) => { await writeSection(i); autoView(2); });
    stage = 3; autoView(3); S.step = 3; S.maxStep = 3;
    await polish();
    stage = 4; autoView(4); try { await autoImages(); } catch {}
    inAuto = false; S.step = 3; S.maxStep = 4; persist(); render(); window.api.call('notify', { title: 'Βοηθός Εργασιών', body: 'Το πρώτο σχέδιο της εργασίας είναι έτοιμο για διάβασμα.' });
    const b = document.createElement('div'); b.className = 'warn'; b.innerHTML = '✅ Έτοιμο το πρώτο σχέδιο. <b>Διάβασε το κείμενο</b>, δες τις παρατηρήσεις του ελέγχου παρακάτω και διόρθωσέ τις. Μετά πάτα «Φωτογραφίες» για να δεις τις εικόνες που διάλεξα και προχώρα στα αρχεία.'; view.prepend(b);
  } catch (e) {
    inAuto = false; S.step = Math.min(stage + 1, 3); persist(); autoView(stage, true); showErr(e);
    const c = document.createElement('div'); c.className = 'card'; c.innerHTML = '<button id="goOn">Συνέχισε χειροκίνητα από εδώ</button>'; view.appendChild(c);
    $('#goOn').onclick = () => { S.step = stage === 0 ? 1 : Math.min(stage, 3); render(); };
  }
}

/* ---------- Βήμα 6: Αρχεία ---------- */
function stepFiles() {
  const chosen = Object.keys(S.chosenImages).length;
  view.innerHTML = `<h1>Δημιουργία αρχείων</h1>
  <div class="card"><b>${esc(S.title)}</b><p class="hint">${S.sections.length} ενότητες · ${chosen} φωτογραφίες · ${S.sources.filter((s) => s.use).length} πηγές<br>
  Θα φτιαχτούν: ${[S.wantWord ? 'Word' : '', S.wantPpt ? 'PowerPoint' : ''].filter(Boolean).join(' και ')}</p></div>
  ${prechecks()}
  <div id="out"></div>`;
  bar(true, '✔ Φτιάξε τα αρχεία', buildFiles, 'ok');
}
function prechecks() {
  const p = settings.profile || {}; const w = [];
  const miss = [['name', 'ονοματεπώνυμο'], ['school', 'όνομα ΣΑΕΚ'], ['course', 'μάθημα'], ['instructor', 'εκπαιδευτής'], ['semester', 'εξάμηνο/τμήμα']].filter(([k]) => !(p[k] || '').trim()).map(([, l]) => l);
  if (miss.length) w.push('Στο εξώφυλλο λείπουν: ' + miss.join(', ') + ' (θα φαίνονται κίτρινα, συμπλήρωσέ τα στο Word ή στο βήμα 1).');
  if (!S.sources.some((s) => s.use)) w.push('Δεν υπάρχουν πηγές· η εργασία θα βγει χωρίς παραπομπές. Πρόσθεσε μόνος σου βιβλιογραφία.');
  const marks = S.sections.reduce((n, s) => n + ((s.text || '').match(/\[\[ΕΛΕΓΧΟΣ/g) || []).length, 0);
  if (marks) w.push(marks + ' σημεία «ΕΛΕΓΧΟΣ» θα βγουν κίτρινα στο Word για να τα επαληθεύσεις.');
  const open = (S.review || []).filter((x) => x.on).length;
  if (open) w.push(open + ' παρατηρήσεις ποιότητας είναι τσεκαρισμένες και δεν έχουν διορθωθεί ακόμη (βήμα 4).');
  if (!S.review) w.push('Δεν έχει γίνει έλεγχος ποιότητας (βήμα 4).');
  return w.length ? '<div class="warn"><b>Πριν συνεχίσεις:</b><ul style="margin:6px 0 0 18px">' + w.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' : '';
}
async function buildCore() {
    if (S.wantPpt && !S.slides.length) {
      S.slides = await call('slides', jobBase(), 'Φτιάχνω τις διαφάνειες…');
      S.slides.forEach((s) => { s.showImage = s.sectionIndex >= 0 && !!S.chosenImages[s.sectionIndex]; });
      // μία φωτογραφία ανά ενότητα: μόνο στην πρώτη διαφάνεια της ενότητας
      const seen = new Set(); S.slides.forEach((s) => { if (s.showImage) { if (seen.has(s.sectionIndex)) s.showImage = false; else seen.add(s.sectionIndex); } });
      persist();
    }
    if (S.wantPpt && S.slides.length && !S.speech) {
      try { S.speech = await call('speech', { ...jobBase(), slides: S.slides }, 'Γράφω τις σημειώσεις παρουσίασης…'); persist(); } catch (e) { showErr(new Error('Οι σημειώσεις παρουσίασης δεν ολοκληρώθηκαν (' + e.message + '). Τα υπόλοιπα αρχεία θα φτιαχτούν κανονικά.')); }
    }
    const r = await call('build', { ...jobBase(), wantWord: S.wantWord, wantPpt: S.wantPpt, wantPdf: S.wantPdf, wantGlossary: S.wantGlossary, speech: S.speech, slides: S.slides, chosenImages: S.chosenImages, folder: S.folder, state: { ...S, result: null } }, 'Φτιάχνω τα αρχεία…');
    S.result = r; S.folder = r.folder; persist();
    return r;
}
async function buildFiles() {
  const out = $('#out'); out.innerHTML = '';
  try {
    const r = await buildCore();
    const mins = Math.max(1, Math.round((S.workMs || 0) / 60000));
    const nTot = (r.kinds ? r.kinds.scholar + r.kinds.web : r.nSources) || 0;
    const open = (f) => `<button class="sec small" data-of="${esc(f)}" style="flex:0 0 auto">Άνοιγμα</button>`;
    const todo = [['cover', 'Συμπλήρωσε τα στοιχεία εξωφύλλου που γράφουν «[συμπληρώστε]»'], ['yellow', `Έλεγξε τα κίτρινα σημεία στο Word (${r.checks.length})`], ['cites', `Δες ότι οι παραπομπές [1], [2]… αντιστοιχούν στις ${r.nSources} πηγές της βιβλιογραφίας`], ['num', 'Επαλήθευσε αριθμούς, νόμους και ονόματα με τις πηγές'], ['own', 'Πρόσθεσε δική σου εμπειρία ή παράδειγμα και διόρθωσε ό,τι δεν ακούγεται σαν δικό σου'], ['rule', 'Έλεγξε τις οδηγίες του εκπαιδευτή (έκταση, δομή)'], ...(S.speech ? [['rehearse', 'Κάνε μία πρόβα της παρουσίασης φωναχτά με τις σημειώσεις']] : [])];
    if (!S.todo) S.todo = {};
    out.innerHTML = `<div class="card"><b>✅ Έτοιμα!</b><p>Φάκελος: <code>${esc(r.folder)}</code></p>
      ${r.files.map((f) => `<div class="row" style="align-items:center;margin:4px 0"><span style="flex:1">📄 ${esc(f.split(/[\\/]/).pop())}</span>${open(f)}</div>`).join('')}
      ${S.wantPdf && !r.pdf ? '<div class="warn">Δεν φτιάχτηκε PDF (χρειάζεται εγκατεστημένο Word). Άνοιξε το Word και διάλεξε Αρχείο → Αποθήκευση ως → PDF.</div>' : ''}
      ${r.bib ? `<p>📚 Φάκελος «Βιβλιογραφία»: ${r.bib.count} άρθρα (αρχείο .bib για Zotero ή Word, περιλήψεις${r.bib.pdfs ? ', ' + r.bib.pdfs + ' PDF ελεύθερης πρόσβασης' : ''}).</p>` : ''}
      ${S.speech ? `<p>🎤 Σημειώσεις παρουσίασης: περίπου <b>${Math.floor(S.speech.seconds / 60)}:${String(S.speech.seconds % 60).padStart(2, '0')}</b> λεπτά ομιλίας (στόχος ${S.speech.minutes}).${S.speech.seconds > S.speech.minutes * 66 ? ' <b>⚠ Βγαίνει μεγαλύτερη από το όριο· μείωσε τις διαφάνειες ή κόψε από το σενάριο.</b>' : S.speech.seconds < S.speech.minutes * 40 ? ' Βγαίνει αρκετά πιο σύντομη από τον στόχο.' : ''}</p>` : ''}
      ${r.backup ? `<p>💾 Αντίγραφο ασφαλείας: <code>${esc(r.backup)}</code></p>` : ''}
      <button id="openF" style="margin-top:6px">Άνοιγμα φακέλου</button></div>
      <div class="card"><b>📊 Τι έγινε</b><p>Διασταυρώθηκαν ${S.sources.length} πηγές (${S.sources.filter((s) => s.kind === 'scholar').length} επιστημονικά άρθρα)· ${S.rounds || 0} κύκλοι αυτόματων διορθώσεων· συνολικός χρόνος εργασίας περίπου ${mins} ${mins === 1 ? 'λεπτό' : 'λεπτά'}.</p></div>
      <div class="card"><b>🛡 Πόσο αξιόπιστη είναι</b><p>Στη βιβλιογραφία: <b>${r.kinds ? r.kinds.scholar : 0}</b> επιστημονικά άρθρα και <b>${r.kinds ? r.kinds.web : 0}</b> ιστοσελίδες (από ${nTot}). Σημεία που θέλουν δική σου επαλήθευση: <b>${r.checks.length}</b>. ${r.cite && r.cite.removedInvalid ? `Αφαιρέθηκαν ${r.cite.removedInvalid} άκυρες παραπομπές. ` : ''}${r.kinds && r.kinds.scholar === 0 ? '<b>⚠ Δεν υπάρχουν επιστημονικές πηγές· στήριξε τα βασικά σημεία σε βιβλίο ή άρθρο του μαθήματος.</b>' : ''}</p></div>
      <div class="card"><b>📨 Βοήθησέ με να βελτιώσω την εφαρμογή</b><p class="hint">Φτιάχνει ένα αρχείο με το αποτέλεσμα και τι έγινε (χωρίς κλειδί, όνομα ή σχολή) και το δείχνει στον φάκελο. Στείλ’ το στον Νίκο.</p>
        <div id="stars" style="font-size:26px;cursor:pointer">${[1, 2, 3, 4, 5].map((n) => `<span data-st="${n}">☆</span>`).join('')}</div>
        <textarea id="fbText" rows="2" placeholder="Τι δούλεψε καλά; Τι σε δυσκόλεψε ή τι έλειπε;" style="width:100%;margin-top:6px"></textarea>
        <label class="chk"><input type="checkbox" id="fbInc" checked> Να περιλαμβάνεται το κείμενο της εργασίας (βοηθά πολύ στη βελτίωση)</label>
        <button id="fbGo" class="sec" style="margin-top:6px">📨 Φτιάξε δείγμα</button><p class="hint" id="fbMsg"></p></div>
      <h2>Τι μένει να κάνεις</h2>
      <div class="card" id="todo">${todo.map(([k, t]) => `<label class="chk"><input type="checkbox" data-td="${k}" ${S.todo[k] ? 'checked' : ''}> ${esc(t)}</label>`).join('')}<p class="hint" id="tdMsg"></p></div>
      <button class="sec" id="newJob">Νέα εργασία</button>`;
    out.querySelectorAll('[data-of]').forEach((b) => b.onclick = () => window.api.call('open:file', { file: b.dataset.of }));
    const upd = () => { const n = todo.filter(([k]) => S.todo[k]).length; $('#tdMsg').textContent = n === todo.length ? '🎉 Όλα έτοιμα για κατάθεση!' : `${n} από ${todo.length} ολοκληρώθηκαν`; };
    out.querySelectorAll('[data-td]').forEach((c) => c.onchange = () => { S.todo[c.dataset.td] = c.checked; persist(); upd(); });
    let fbRate = 0;
    out.querySelectorAll('[data-st]').forEach((s) => s.onclick = () => { fbRate = +s.dataset.st; out.querySelectorAll('[data-st]').forEach((x) => x.textContent = +x.dataset.st <= fbRate ? '★' : '☆'); });
    $('#fbGo').onclick = async () => {
      const job = { topic: S.topic, title: S.title, course: (settings.profile || {}).course, specialty: (settings.profile || {}).specialty, pages: S.pages, slideCount: S.slideCount, minutes: S.minutes,
        workMin: Math.round((S.workMs || 0) / 60000), rounds: S.rounds, instructions: S.instructions, sources: S.sources.map((s) => ({ kind: s.kind, title: s.title, uri: s.uri, use: s.use })),
        checks: r.checks || [], sections: S.sections.map((s) => ({ heading: s.heading, text: s.text })) };
      const res = await window.api.call('feedback:make', { job, rating: fbRate, comment: $('#fbText').value, includeText: $('#fbInc').checked, log: feed.map((f) => `${f.t} ${f.m}`) });
      $('#fbMsg').textContent = res.ok ? '✅ Το αρχείο δημιουργήθηκε στην Επιφάνεια εργασίας, στον φάκελο «Δείγμα για βελτιώσεις». Στείλ’ το στον Νίκο (email, Viber ή WhatsApp).' : 'Σφάλμα: ' + res.error;
    };
    upd();
    window.api.call('notify', { title: 'Βοηθός Εργασιών', body: 'Τα αρχεία της εργασίας είναι έτοιμα.' });
    $('#openF').onclick = () => window.api.call('open:folder', { folder: r.folder });
    $('#newJob').onclick = async () => { await flush(); newWork(); render(); };
  } catch (e) { showErr(e); }
}

/* ---------- Ζωντανή προεπισκόπηση + παρακολούθηση αλλαγών (όπως τα «Track Changes» του Word) ---------- */
let rdStats = { n: 0, w: 0, long: 0 }, pvRead = false, histSrc = 'εργαλείο της εφαρμογής';
let pvT = null, pvPrev = null, pvLogo, pvWork = '', pvLast = {}, pvTrk = {}, pvTrackOn = true, pvToastT = null;
try { if (localStorage.getItem('pvHidden') === '1') document.body.classList.add('nosplit'); if (localStorage.getItem('pvTrackOff') === '1') pvTrackOn = false; if (localStorage.getItem('pvRead') === '1') pvRead = true; } catch {}
function pvSchedule() { clearTimeout(pvT); pvT = setTimeout(pvRender, 180); }
function pvBlocks(text) {
  const out = []; const strip = (t) => t.replace(/\*\*/g, '');
  for (const raw of String(text || '').replace(/\r/g, '').trim().split(/\n\s*\n/)) {
    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean); if (!lines.length) continue;
    const rest = [];
    const flushR = () => {
      if (!rest.length) return; const ls = rest.splice(0);
      if (ls.length >= 2 && ls.every((l) => l.startsWith('|'))) { const rows = ls.filter((l) => !/^\|[\s:|-]+\|?$/.test(l)).map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); if (rows.length >= 2) return out.push({ t: 'table', rows, key: ls.join('|') }); }
      if (ls.every((l) => /^[-•*]\s+/.test(l))) return ls.forEach((l) => out.push({ t: 'li', md: l.replace(/^[-•*]\s+/, ''), key: l }));
      if (ls.every((l) => /^\d{1,2}[.)]\s+/.test(l))) return ls.forEach((l) => out.push({ t: 'nl', md: l.replace(/^\d{1,2}[.)]\s+/, ''), key: l }));
      const m = ls.join(' '); out.push({ t: 'p', md: m, key: m });
    };
    lines.forEach((l) => {
      if (/^#{2,4}\s+\S/.test(l) || (/^\*\*[^*]{3,80}\*\*:?$/.test(l) && !/[.;]$/.test(l.replace(/\*\*:?$/, '')))) { flushR(); out.push({ t: 'sub', md: strip(l.replace(/^#+\s*/, '')).replace(/:$/, ''), key: l }); }
      else if (/^#\s+\S/.test(l)) { /* αγνοείται */ } else rest.push(l);
    });
    flushR();
  }
  return out;
}
const pvInline = (md) => esc(md).replace(/\[\[ΕΛΕΓΧΟΣ:([^\]]*)\]\]/g, '<span class="need">[ΕΛΕΓΧΟΣ:$1]</span>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:]|$)/g, '$1<i>$2</i>');
// Διαφορά λέξεων (LCS): επιστρέφει HTML με <del> (αφαιρέθηκε) και <ins> (προστέθηκε) + μετρητές
function wordDiff(a, b) {
  const clean = (t) => String(t).replace(/\*\*/g, '').replace(/\[\[ΕΛΕΓΧΟΣ:/g, '[ΕΛΕΓΧΟΣ:').replace(/\]\]/g, ']');
  const A = clean(a).split(/\s+/).filter(Boolean), B = clean(b).split(/\s+/).filter(Boolean);
  const n = A.length, m = B.length; let adds = 0, dels = 0;
  if (n * m > 2500000) return { html: `<del>${esc(A.join(' '))}</del> <ins>${esc(B.join(' '))}</ins>`, adds: m, dels: n };
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push(esc(A[i])); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) { out.push(`<del>${esc(A[i])}</del>`); i++; dels++; }
    else { out.push(`<ins>${esc(B[j])}</ins>`); j++; adds++; }
  }
  while (i < n) { out.push(`<del>${esc(A[i++])}</del>`); dels++; }
  while (j < m) { out.push(`<ins>${esc(B[j++])}</ins>`); adds++; }
  return { html: out.join(' ').replace(/<\/del> <del>/g, ' ').replace(/<\/ins> <ins>/g, ' '), adds, dels };
}
// Ταίριασμα παλιών και νέων μπλοκ ενότητας: ίδια μπλοκ μένουν, τα υπόλοιπα ζευγαρώνονται κατά σειρά
function blockDiff(oldB, newB) {
  const n = oldB.length, m = newB.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = oldB[i].key === newB[j].key ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops = []; let i = 0, j = 0, dg = [], ig = [];
  const flushG = () => {
    let a = 0;
    while (a < dg.length || a < ig.length) {
      const o = dg[a], nw = ig[a];
      if (o && nw && o.t === nw.t) ops.push({ k: 'mod', o, n: nw }); else { if (o) ops.push({ k: 'del', o }); if (nw) ops.push({ k: 'ins', n: nw }); }
      a++;
    }
    dg = []; ig = [];
  };
  while (i < n && j < m) {
    if (oldB[i].key === newB[j].key) { flushG(); ops.push({ k: 'same', n: newB[j] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) dg.push(oldB[i++]); else ig.push(newB[j++]);
  }
  while (i < n) dg.push(oldB[i++]); while (j < m) ig.push(newB[j++]);
  flushG(); return ops;
}
// Παρακολούθηση: τι άλλαξε από πρόγραμμα (όχι πληκτρολόγηση) από την τελευταία αποδοχή
function pvTrack() {
  const secs = S.sections || [];
  if (pvWork !== S.workId) { pvWork = S.workId; pvLast = {}; pvTrk = {}; pvPrev = null; secs.forEach((x, i) => { pvLast[i] = x.text || ''; }); return null; }
  const ae = document.activeElement, typing = !!(ae && ae.matches && ae.matches('textarea[data-t]'));
  let moved = null;
  secs.forEach((x, i) => {
    const cur = x.text || '', was = pvLast[i];
    if (was === undefined) { pvLast[i] = cur; return; }
    if (cur === was) return;
    pvLast[i] = cur;
    if (typing) { const d = wordCount(cur) - wordCount(was); histAdd({ k: 'typed', s: i, a: Math.max(0, d), d: Math.max(0, -d) }); return; }
    if (!was.trim()) { if (cur.trim()) histAdd({ k: 'gen', s: i, a: wordCount(cur) }); return; } // πρώτη συγγραφή: όχι «αλλαγή»
    if (!pvTrk[i]) pvTrk[i] = { orig: was };
    if (pvTrk[i].orig === cur) { delete pvTrk[i]; return; }
    const d = wordDiff(pvTrk[i].orig, cur); pvTrk[i].adds = d.adds; pvTrk[i].dels = d.dels;
    const dd = wordDiff(was, cur); histAdd({ k: 'app', s: i, a: dd.adds, d: dd.dels, src: histSrc }); histSrc = 'εργαλείο της εφαρμογής';
    moved = { i, adds: d.adds, dels: d.dels };
  });
  Object.keys(pvLast).forEach((k) => { if (!secs[+k]) { delete pvLast[k]; delete pvTrk[k]; } });
  return moved;
}
function pvToast(m) {
  let t = $('#pvToast'); if (!t) { t = document.createElement('div'); t.id = 'pvToast'; document.body.appendChild(t); }
  const s = S.sections[m.i]; clearTimeout(pvToastT);
  t.innerHTML = `✏️ <b>Άλλαξε η ενότητα ${m.i + 1}</b> «${esc((s.heading || '').slice(0, 40))}»<br><small>+${m.adds} λέξεις · −${m.dels} λέξεις</small><div><button class="small chatx" id="ptShow">Δες την αλλαγή</button> <button class="sec small chatx" id="ptUndo">Αναίρεση</button></div>`;
  t.classList.add('on');
  $('#ptShow').onclick = () => { document.body.classList.remove('nosplit'); try { localStorage.setItem('pvHidden', '0'); } catch {} t.classList.remove('on'); pvRender(); };
  $('#ptUndo').onclick = () => { pvReject(m.i); t.classList.remove('on'); };
  pvToastT = setTimeout(() => t.classList.remove('on'), 9000);
}
function pvAccept(i) { histAdd({ k: 'accept', s: i }); delete pvTrk[i]; pvRender(); }
function pvReject(i) {
  const tr = pvTrk[i]; if (!tr || !S.sections[i]) return;
  if (typeof pushUndo === 'function') pushUndo();
  histAdd({ k: 'reject', s: i }); S.sections[i].text = tr.orig; pvLast[i] = tr.orig; delete pvTrk[i]; S.slides = []; S.speech = null; persist();
  if (S.step === 3) stepText(true); pvRender();
}
function pvLiveBar() {
  let el = $('#pvLive');
  if (!el) { const h = document.querySelector('.pvhead'); if (!h) return; el = document.createElement('div'); el.id = 'pvLive'; h.insertAdjacentElement('afterend', el); }
  const items = [...LIVE.values()];
  el.classList.toggle('on', items.length > 0);
  el.innerHTML = items.slice(0, 6).map((x) => `<span class="lv"><i></i>${x.label}${x.idx !== null && S.sections[x.idx] ? ' · ενότητα ' + (x.idx + 1) + ' «' + esc((S.sections[x.idx].heading || '').slice(0, 34)) + '»' : ''}</span>`).join('') + (items.length > 6 ? `<span class="lv">+${items.length - 6} ακόμη</span>` : '');
}
async function pvRender() {
  const root = $('#pvPage'); if (!root || document.body.classList.contains('lib')) return;
  pvLiveBar();
  const liveSecs = new Set([...LIVE.values()].filter((x) => x.idx !== null).map((x) => x.idx));
  const wkb = (i) => (liveSecs.has(i) ? ' <span class="wk">● δουλεύω εδώ</span>' : '');
  const moved = pvTrack();
  const visible = !document.body.classList.contains('nosplit') && $('#preview').offsetParent;
  if (!visible) { if (moved) pvToast(moved); return; }
  if (pvLogo === undefined) { try { pvLogo = (await window.api.call('logo:get')).data || null; } catch { pvLogo = null; } }
  const f = getFmt(), pal = FMT_PAL[f.palette] || FMT_PAL.navy || { accent: '1F3A5F' }, acc = '#' + pal.accent, hc = f.blackHeadings ? '#000' : acc;
  const p = settings.profile || {}, secs = S.sections || [];
  const title = S.title || S.topic || 'Τίτλος εργασίας';
  const base = `font-family:'${f.font}',serif;font-size:${f.size}pt;line-height:${f.lineSpacing};`;
  const padS = `padding:${f.marginTop}cm ${f.marginRight}cm ${f.marginBottom}cm ${f.marginLeft}cm;`;
  const cs = f.coverStyle, left = cs === 'modern';
  const titleH = cs === 'band' ? `<div style="background:${acc};color:#fff;text-align:center;padding:30px 20px"><div style="font-size:${f.size * 2.1}pt;font-weight:700">${esc(title)}</div><div style="margin-top:8px;font-size:${f.size * 1.2}pt">${p.course ? 'Μάθημα: ' + esc(p.course) : ''}</div></div>`
    : cs === 'framed' ? `<div style="border:3px solid ${acc};text-align:center;padding:30px 20px"><div style="font-size:${f.size * 2.1}pt;font-weight:700;color:${acc}">${esc(title)}</div><div style="margin-top:8px;font-size:${f.size * 1.2}pt">${p.course ? 'Μάθημα: ' + esc(p.course) : ''}</div></div>`
    : `<div style="text-align:${left ? 'left' : 'center'};${left ? `border-left:6px solid ${acc};padding-left:14px` : `border-bottom:2px solid ${acc};padding-bottom:10px`}"><div style="font-size:${f.size * 2.1}pt;font-weight:700;color:${acc}">${esc(title)}</div></div><div style="text-align:${left ? 'left' : 'center'};margin-top:10px;font-size:${f.size * 1.2}pt">${p.course ? 'Μάθημα: ' + esc(p.course) : ''}</div>`;
  const al = left ? 'left' : 'center';
  const fields = [['Ονοματεπώνυμο:', p.name], ['Εκπαιδευτής:', p.instructor], ['Εξάμηνο / Τμήμα:', p.semester], ['Ημερομηνία:', new Date().toLocaleDateString('el-GR')]];
  const cover = `<div class="sheet cover" style="${base}${padS}">${pvLogo ? `<div style="text-align:${al}"><img src="${esc(pvLogo)}" style="max-height:90px;max-width:190px"></div>` : ''}
    <div style="text-align:${al};margin-top:30px;font-weight:700;font-size:${f.size * 1.4}pt">${esc(p.school || '[Όνομα ΣΑΕΚ]')}</div>
    <div style="text-align:${al}">${p.specialty ? 'Ειδικότητα: ' + esc(p.specialty) : ''}</div>
    <div style="margin-top:130px">${titleH}</div>
    <div style="margin-top:auto;padding-top:80px"><table style="width:100%;border-collapse:collapse">${fields.map(([a, b]) => `<tr><td style="border:none;padding:4px 0;width:32%;font-weight:700">${a}</td><td style="border:none;padding:4px 0">${esc(b || '')}</td></tr>`).join('')}</table></div></div>`;
  const prev = pvPrev; const now = {}; let words = 0, nTrk = 0;
  let curSec = 0; rdStats = { n: 0, w: 0, long: 0 };
  const blockHtml = (b, cls, innerOverride) => {
    const inner = innerOverride !== undefined ? innerOverride : (pvRead && b.t === 'p' ? pvReadHtml(b.md || '') : pvInline(b.md || ''));
    if (b.t === 'sub') return `<h3 data-s="${curSec}" class="pvs${cls}" style="color:${hc};font-size:${f.size + 1}pt">${inner}</h3>`;
    if (b.t === 'table') return `<table data-s="${curSec}" class="${cls}">${b.rows.map((r, ri) => `<tr>${r.map((c) => ri ? `<td>${pvInline(c)}</td>` : `<th style="background:#${pal.tint || 'eee'}">${pvInline(c)}</th>`).join('')}</tr>`).join('')}</table>`;
    if (b.t === 'li' || b.t === 'nl') return `<${b.t === 'li' ? 'ul' : 'ol'} class="one"><li data-s="${curSec}" class="${cls}" style="text-align:left">${inner}</li></${b.t === 'li' ? 'ul' : 'ol'}>`;
    return `<p data-s="${curSec}" class="${cls}" style="margin-bottom:${f.spaceAfter}pt;text-align:${f.align};${f.indent ? `text-indent:${f.indent}cm` : ''}">${inner}</p>`;
  };
  const body = secs.map((s, i) => {
    curSec = i; const bl = pvBlocks(s.text); words += wordCount(s.text); now[i] = bl.map((b) => b.key); now['h' + i] = s.heading;
    const im = S.chosenImages && S.chosenImages[i], half = Math.max(0, Math.ceil(bl.length / 2) - 1);
    const fig = im ? `<figure><img src="${esc(im.dataUrl || im.thumb)}" alt=""><figcaption>${im.kind === 'diagram' ? 'Σχεδιάγραμμα του συγγραφέα' : im.kind === 'own' ? 'Φωτογραφία του συγγραφέα' : esc(im.title || '')}</figcaption></figure>` : '';
    const trk = pvTrackOn ? pvTrk[i] : null; let html, bar = '';
    if (trk) {
      nTrk++;
      const ops = blockDiff(pvBlocks(trk.orig), bl);
      html = ops.map((o) => {
        if (o.k === 'same') return blockHtml(o.n, '');
        if (o.k === 'ins') return blockHtml(o.n, ' tins');
        if (o.k === 'del') return blockHtml(o.o, ' tdel');
        if (o.n.t === 'p' || o.n.t === 'sub') { const d = wordDiff(o.o.md, o.n.md); return blockHtml(o.n, ' tmod', d.html); }
        return blockHtml(o.n, ' tins');
      }).join('');
      bar = `<div class="trk"><span>✏️ Αλλαγές: <b class="ad">+${trk.adds}</b> <b class="dl">−${trk.dels}</b> λέξεις</span><span><button class="small chatx" data-pa="${i}">✓ Αποδοχή</button> <button class="sec small chatx" data-pr="${i}">↶ Απόρριψη</button></span></div>`;
    } else {
      const old = prev && prev[i] ? new Set(prev[i]) : null; const hSame = prev && prev['h' + i] === s.heading;
      html = bl.map((b, k) => blockHtml(b, old && !old.has(b.key) ? ' chg' : '') + (im && k === half ? fig : '')).join('');
      if (!bl.length && im) html = fig;
      return `<h1 class="pvh${prev && !hSame ? ' chg' : ''}${liveSecs.has(i) ? ' working' : ''}" style="color:${hc};font-size:${f.size + 4}pt;border-bottom:1px solid ${hc}">${i + 1}. ${esc(s.heading)}${wkb(i)}</h1>${html || '<p class="pvempty">(η ενότητα δεν έχει γραφτεί ακόμα)</p>'}<div style="height:14pt"></div>`;
    }
    return `<h1 class="pvh${liveSecs.has(i) ? ' working' : ''}" style="color:${hc};font-size:${f.size + 4}pt;border-bottom:1px solid ${hc}">${i + 1}. ${esc(s.heading)}${wkb(i)}</h1>${bar}${html}${fig}<div style="height:14pt"></div>`;
  }).join('');
  const bodySheet = secs.length ? `<div class="sheet" style="${base}${padS}min-height:1000px">${body}</div>` : `<div class="sheet" style="${base}${padS}min-height:400px"><p class="pvempty">Εδώ θα εμφανίζεται η εργασία σου καθώς γράφεται. Κάθε αλλαγή φαίνεται αμέσως: τα νέα με πράσινο, τα σβησμένα με κόκκινο.</p></div>`;
  const keep = $('#pvScroll').scrollTop;
  root.innerHTML = cover + bodySheet;
  const w = $('#pvScroll').clientWidth - 32, z = Math.min(1, w / 794); root.style.transform = `scale(${z})`; root.style.marginBottom = `${-(1 - z) * root.offsetHeight}px`;
  $('#pvScroll').scrollTop = keep;
  if (pvFollow) { pvFollow = false; const w = root.querySelector('h1.pvh.working'); if (w) w.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  root.querySelectorAll('[data-pa]').forEach((b) => b.onclick = () => pvAccept(+b.dataset.pa));
  root.querySelectorAll('[data-pr]').forEach((b) => b.onclick = () => pvReject(+b.dataset.pr));
  const wpp = Math.max(150, Math.round(520 * (1.5 / f.lineSpacing) * Math.pow(12 / f.size, 2)));
  $('#pvInfo').textContent = `${fmtNum(words)} λέξεις · ≈ ${Math.max(0, Math.ceil(words / wpp))} σελ. κειμένου` + (pvRead && rdStats.n ? ` · 📖 ${readLabel()}` : '');
  $('#pvReadTog').classList.toggle('off', !pvRead);
  const ta = $('#pvTrackAll'); if (ta) { ta.classList.toggle('hidden', !Object.keys(pvTrk).length); ta.textContent = `✓ Αποδοχή όλων (${Object.keys(pvTrk).length})`; }
  const first = root.querySelector('.tmod,.tins,.tdel,.chg');
  if (first && (moved || prev)) { const r = first.getBoundingClientRect(), sc = $('#pvScroll').getBoundingClientRect(); if (moved && (r.top < sc.top + 20 || r.bottom > sc.bottom - 20)) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); else if (!moved && !nTrk && (r.top < sc.top + 20 || r.bottom > sc.bottom - 20)) first.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  pvPrev = now;
}
window.addEventListener('resize', pvSchedule);
$('#btnPreview').onclick = () => { const h = document.body.classList.toggle('nosplit'); try { localStorage.setItem('pvHidden', h ? '1' : '0'); } catch {} if (!h) { pvPrev = null; pvRender(); } };
$('#pvHide').onclick = () => $('#btnPreview').click();
$('#pvTrackAll').onclick = () => { pvTrk = {}; pvRender(); };
$('#pvTrackTog').onclick = () => { pvTrackOn = !pvTrackOn; try { localStorage.setItem('pvTrackOff', pvTrackOn ? '0' : '1'); } catch {} $('#pvTrackTog').classList.toggle('off', !pvTrackOn); pvRender(); };
$('#pvTrackTog').classList.toggle('off', !pvTrackOn);
$('#pvReadTog').onclick = () => { pvRead = !pvRead; try { localStorage.setItem('pvRead', pvRead ? '1' : '0'); } catch {} pvRender(); };
$('#pvHist').onclick = histOpen;

// Αναγνωσιμότητα (ιδέα: Hemingway Editor): χρωματίζει τις μακριές προτάσεις και δίνει εκτίμηση
function pvReadHtml(md) {
  const parts = md.split(/(?<=[.;!?])\s+(?=[\p{Lu}«"(\d\[])/u);
  return parts.map((t) => {
    const n = (t.match(/[\p{L}\p{N}]+/gu) || []).length; rdStats.n++; rdStats.w += n; if (n > 25) rdStats.long++;
    const c = n > 35 ? 'rdR' : n > 25 ? 'rdY' : '';
    return c ? `<span class="${c}" title="${n} λέξεις· δοκίμασε να τη σπάσεις σε δύο">${pvInline(t)}</span>` : pvInline(t);
  }).join(' ');
}
function readLabel() {
  const asl = rdStats.w / Math.max(1, rdStats.n), lp = Math.round(100 * rdStats.long / Math.max(1, rdStats.n));
  const lvl = asl <= 18 && lp < 10 ? 'Εύκολη ανάγνωση' : asl <= 24 && lp < 25 ? 'Μέτρια ανάγνωση' : 'Δύσκολη ανάγνωση';
  return `${lvl} (μέση πρόταση ${Math.round(asl)} λέξεις, ${lp}% μακριές)`;
}
// Ιστορικό δουλειάς (ιδέα: Grammarly Authorship): τι έγραψες εσύ, τι έκανε η εφαρμογή
function histAdd(e) {
  S.history = S.history || []; const now = Date.now(), last = S.history[S.history.length - 1];
  if (last && last.k === e.k && last.s === e.s && (e.k === 'typed') && now - last.t < 120000) { last.a += e.a || 0; last.d += e.d || 0; last.t = now; }
  else S.history.push({ ...e, t: now });
  while (S.history.length > 400) S.history.shift();
}
function histSummary() {
  const h = S.history || []; const sum = (k, f) => h.filter((x) => x.k === k).reduce((n, x) => n + (x[f] || 0), 0);
  const ms = S.workMs || 0, mins = Math.round(ms / 60000);
  return { typed: sum('typed', 'a'), gen: sum('gen', 'a'), appAdd: sum('app', 'a'), appDel: sum('app', 'd'), acc: h.filter((x) => x.k === 'accept').length, rej: h.filter((x) => x.k === 'reject').length, mins, h };
}
function histOpen() {
  const m = histSummary(); const secName = (i) => (S.sections[i] ? `«${S.sections[i].heading}»` : `ενότητα ${i + 1}`);
  const line = (x) => ({ typed: `✍️ Έγραψες εσύ ${x.a} λέξεις στην ενότητα ${secName(x.s)}${x.d ? ` (και έσβησες ${x.d})` : ''}`, gen: `🤖 Η εφαρμογή έγραψε την ενότητα ${secName(x.s)} (${x.a} λέξεις)`, app: `🔧 Αλλαγή από ${esc(x.src || 'την εφαρμογή')} στην ενότητα ${secName(x.s)}: +${x.a} −${x.d} λέξεις`, accept: `✓ Αποδέχτηκες αλλαγές στην ενότητα ${secName(x.s)}`, reject: `↶ Απέρριψες αλλαγές στην ενότητα ${secName(x.s)}` })[x.k] || '';
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:40';
  const summaryTxt = `Ιστορικό εργασίας «${S.title || S.topic}»: χρόνος δουλειάς περίπου ${m.mins} λεπτά· λέξεις που έγραψα εγώ ${m.typed}· λέξεις που έγραψε η εφαρμογή ${m.gen}· αλλαγές από εργαλεία της εφαρμογής +${m.appAdd} −${m.appDel} λέξεις· αποδεκτές αλλαγές ${m.acc}, απορριφθείσες ${m.rej}.`;
  d.innerHTML = `<div class="card" style="width:640px;max-height:88vh;overflow:auto;margin:0"><h1>🕘 Ιστορικό της δουλειάς σου</h1>
    <div class="row" style="flex-wrap:wrap;gap:8px"><span class="tag">⏱ ~${m.mins} λεπτά δουλειάς</span><span class="tag">✍️ ${m.typed} λέξεις δικές σου</span><span class="tag">🤖 ${m.gen} λέξεις από την εφαρμογή</span><span class="tag">🔧 +${m.appAdd} / −${m.appDel} από εργαλεία</span><span class="tag">✓ ${m.acc} αποδεκτές · ↶ ${m.rej} απορριφθείσες</span></div>
    <p class="hint">Δείχνει πώς δούλεψες: τι έγραψες μόνος σου και τι έκανε η εφαρμογή. Είναι ιστορικό για σένα, δεν αποτελεί απόδειξη. Αν το σχολείο ή ο καθηγητής ζητά δήλωση χρήσης τεχνητής νοημοσύνης, δήλωσέ την.</p>
    <div style="max-height:46vh;overflow:auto;border:1px solid var(--bd);border-radius:8px;padding:8px">${m.h.length ? m.h.slice().reverse().slice(0, 120).map((x) => `<div style="margin:4px 0;font-size:13.5px"><small style="color:var(--mute)">${new Date(x.t).toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short' })}</small> ${line(x)}</div>`).join('') : '<p class="hint">Δεν έχει καταγραφεί τίποτα ακόμα. Όσο δουλεύεις, θα εμφανίζεται εδώ.</p>'}</div>
    <div style="text-align:right;margin-top:12px"><button class="sec" id="hCopy">Αντιγραφή σύνοψης</button> <button id="hClose">Κλείσιμο</button></div></div>`;
  document.body.appendChild(d); d.querySelector('#hClose').onclick = () => d.remove();
  d.querySelector('#hCopy').onclick = async () => { try { await navigator.clipboard.writeText(summaryTxt); status('Η σύνοψη αντιγράφηκε.'); } catch { status('Δεν μπόρεσα να αντιγράψω.'); } };
}
// Εύρεση του επιλεγμένου κομματιού μέσα στο κείμενο της ενότητας (ακριβές κομμάτι ή η παράγραφος που το περιέχει)
function locateIn(src, text) {
  if (src.includes(text)) return { target: text, exact: true };
  const norm = (t) => t.replace(/\*\*|\*|\[\[ΕΛΕΓΧΟΣ:[^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim(), nt = norm(text);
  const hit = String(src).split(/\n\s*\n/).find((pp) => norm(pp).includes(nt));
  return hit ? { target: hit, exact: false } : null;
}
// Μπάρα επεξεργασίας πάνω στο επιλεγμένο κείμενο της προεπισκόπησης (ιδέα: «Refine» του Google Docs)
let selCtx = null;
function selBarBuild() {
  if ($('#selBar')) return;
  const d = document.createElement('div'); d.id = 'selBar'; d.className = 'hidden';
  d.innerHTML = MODES.map(([m, l]) => `<button class="sec small" data-sm="${m}">${l}</button>`).join('') + '<button class="small" data-sm="source">🔎 Βρες πηγή</button>';
  document.body.appendChild(d); d.onmousedown = (e) => e.preventDefault();
  d.querySelectorAll('[data-sm]').forEach((b) => b.onclick = () => selAct(b.dataset.sm));
}
document.addEventListener('mouseup', (e) => setTimeout(() => {
  selBarBuild(); const bar = $('#selBar'); if (e.target.closest && e.target.closest('#selBar')) return;
  const sel = window.getSelection(); const node = sel && sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
  const el = node && node.closest ? node.closest('#pvPage [data-s]') : null; const text = sel ? sel.toString().replace(/\s+/g, ' ').trim() : '';
  if (!el || sel.isCollapsed || text.length < 8 || busy || document.body.classList.contains('lib')) { bar.classList.add('hidden'); return; }
  const r = sel.getRangeAt(0).getBoundingClientRect();
  selCtx = { sec: +el.dataset.s, text };
  bar.classList.remove('hidden'); const bw = bar.offsetWidth;
  bar.style.left = Math.max(8, Math.min(window.innerWidth - bw - 8, r.left)) + 'px'; bar.style.top = (r.top > 56 ? r.top - 44 : r.bottom + 8) + 'px';
}, 0));
document.addEventListener('scroll', () => { const b = $('#selBar'); if (b) b.classList.add('hidden'); }, true);
async function selAct(mode) {
  const c = selCtx; if (!c) return; $('#selBar').classList.add('hidden');
  const sec = S.sections[c.sec]; if (!sec) return;
  const loc = locateIn(sec.text || '', c.text);
  if (!loc) return status('Δεν βρήκα το σημείο στο κείμενο. Επίλεξε κείμενο μέσα σε μία παράγραφο.');
  try {
    if (mode === 'source') return await selFindSource(c, loc);
    const nw = await call('rewrite', { job: jobBase(), idx: c.sec, text: loc.target, mode }, 'Ξαναγράφω το επιλεγμένο κομμάτι…');
    pushUndo(); histSrc = 'επεξεργασία επιλεγμένου κειμένου'; sec.text = sec.text.replace(loc.target, () => nw); S.slides = []; S.speech = null; persist();
    if (S.step === 3) stepText(true); pvRender(); window.getSelection().removeAllRanges();
  } catch (e) { showErr(e); }
}
async function selFindSource(c, loc) {
  const r = await call('source:find', { topic: S.topic || S.title, sentence: c.text }, 'Αναζητώ πηγή που στηρίζει την πρόταση…');
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:40';
  d.innerHTML = `<div class="card" style="width:640px;max-height:88vh;overflow:auto;margin:0"><h1>🔎 Πηγή για την πρόταση</h1><p class="hint"><i>«${esc(c.text.slice(0, 220))}»</i></p><p>${esc(r.verdict || 'Δεν πήρα απάντηση.')}</p>
    ${r.sources.length ? r.sources.map((x, k) => `<div class="card" style="margin:8px 0"><b>${esc(x.title)}</b><br><small><a href="${esc(x.uri)}" target="_blank">${esc(x.uri.slice(0, 80))}</a> · ${esc(x.relLabel || '')}</small><div style="margin-top:6px"><button class="small" data-add="${k}">Πρόσθεσε ως πηγή με παραπομπή</button></div></div>`).join('') : '<p class="hint">Δεν βρέθηκε αξιόπιστη πηγή. Δοκίμασε να γενικεύσεις ή να σβήσεις την πρόταση.</p>'}
    <p class="hint">Διάβασε την πηγή πριν την κρατήσεις: η εφαρμογή δεν μπορεί να εγγυηθεί ότι λέει ακριβώς αυτό.</p>
    <div style="text-align:right"><button class="sec" id="srcClose">Κλείσιμο</button></div></div>`;
  document.body.appendChild(d); d.querySelector('#srcClose').onclick = () => d.remove();
  d.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => {
    const src = r.sources[+b.dataset.add]; let ex = S.sources.find((x) => x.uri === src.uri && x.use);
    if (!ex) { ex = { ...src, use: true }; S.sources.push(ex); }
    const n = S.sources.filter((x) => x.use).indexOf(ex) + 1; const sec = S.sections[c.sec];
    const cite = (t) => t.replace(/([.;!?·]?)(\s*)$/, (m, p, sp) => ` [${n}]${p}${sp}`);
    pushUndo(); histSrc = 'προσθήκη πηγής'; sec.text = loc.exact ? sec.text.replace(loc.target, () => cite(loc.target)) : sec.text.replace(loc.target, () => cite(loc.target));
    S.slides = []; S.speech = null; persist(); d.remove(); if (S.step === 3) stepText(true); pvRender(); status(`Η πηγή μπήκε στη λίστα ως [${n}] και η παραπομπή στο κείμενο.`);
  });
}

/* ---------- Συνομιλία (φούσκα κάτω δεξιά) ---------- */
const CHAT_NUM = { size: [8, 20], lineSpacing: [1, 3], marginTop: [0.5, 6], marginBottom: [0.5, 6], marginLeft: [0.5, 6], marginRight: [0.5, 6], indent: [0, 3] };
let chatOpen = false, chatBusy = false, chatLibMsgs = [];
const chatMsgs = () => (document.body.classList.contains('lib') ? chatLibMsgs : (S.chat = S.chat || []));
function chatCtx() {
  const lib = document.body.classList.contains('lib');
  const f = getFmt();
  return { step: lib ? -1 : S.step, stepName: lib ? 'Οθόνη «Οι εργασίες μου»' : STEPS[S.step], topic: lib ? '' : S.topic, title: lib ? '' : S.title, instructions: lib ? '' : S.instructions,
    formatSummary: `γραμματοσειρά ${f.font}, ${f.size}pt, διάστιχο ${f.lineSpacing}, ${f.align === 'justify' ? 'πλήρης στοίχιση' : 'αριστερή στοίχιση'}, χρώματα ${f.palette}, εξώφυλλο ${f.coverStyle}`,
    palettes: Object.keys(FMT_PAL), covers: Object.keys(FMT_COV), sections: lib ? [] : S.sections.map((x) => ({ heading: x.heading, text: x.text || '' })) };
}
function chatBuild() {
  if ($('#chatFab')) return;
  const fab = document.createElement('button');
  fab.id = 'chatFab'; fab.className = 'chatx'; fab.title = 'Συνομιλία με τον βοηθό';
  fab.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z"/></svg><span id="chatDot" class="hidden"></span>';
  const pn = document.createElement('div');
  pn.id = 'chatPanel'; pn.className = 'hidden';
  pn.innerHTML = '<div class="chead"><div><b>Βοηθός συνομιλίας</b><div class="csub" id="chatSub"></div></div><button class="ghost chatx" id="chatClose" title="Κλείσιμο">✕</button></div><div id="chatList"></div><div id="chatSugg"></div><div class="cin"><textarea id="chatIn" rows="1" placeholder="Ρώτα κάτι ή γράψε μια αλλαγή…"></textarea><button class="chatx" id="chatSend" title="Αποστολή">➤</button></div>';
  document.body.appendChild(pn); document.body.appendChild(fab);
  const toggle = () => { chatOpen = !chatOpen; pn.classList.toggle('hidden', !chatOpen); fab.classList.toggle('open', chatOpen); $('#chatDot').classList.add('hidden'); if (chatOpen) { chatRefresh(); setTimeout(() => $('#chatIn').focus(), 50); } };
  fab.onclick = toggle; $('#chatClose').onclick = toggle;
  $('#chatSend').onclick = () => chatSend();
  const ta = $('#chatIn');
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); chatSend(); } };
  ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(110, ta.scrollHeight) + 'px'; };
}
const chatHtml = (t) => esc(t).replace(/\n/g, '<br>');
function chatRefresh() {
  chatBuild();
  const list = $('#chatList'); if (!list) return;
  const lib = document.body.classList.contains('lib');
  $('#chatSub').textContent = lib ? 'Ρώτα ό,τι θες για την εφαρμογή' : (S.title || S.topic || 'Νέα εργασία');
  const m = chatMsgs();
  list.innerHTML = (m.length ? '' : `<div class="cm bot">Γεια σου! Μπορείς να με ρωτήσεις ό,τι θες ή να μου πεις μια αλλαγή, και θα την κάνω στην εργασία σου.${lib ? '' : ' Π.χ. «κάνε την εισαγωγή πιο σύντομη» ή «άλλαξε τη γραμματοσειρά σε Times New Roman».'}</div>`) +
    m.map((x, i) => `<div class="cm ${x.role === 'user' ? 'me' : 'bot'}">${chatHtml(x.text)}${(x.done || []).length ? '<div class="cdone">' + x.done.map((d) => '✅ ' + esc(d)).join('<br>') + (x.canUndo && i === m.length - 1 && chatUndoFn ? ' <a href="#" id="chatUndo">Αναίρεση</a>' : '') + '</div>' : ''}</div>`).join('') +
    (chatBusy ? '<div class="cm bot typing"><span></span><span></span><span></span></div>' : '');
  const sg = $('#chatSugg');
  const hasText = !lib && S.sections.some((x) => x.text);
  const sugg = lib ? ['Πώς ξεκινάω μια εργασία;', 'Τι κάνει το κουμπί «Αντίγραφο για βελτίωση»;'] : hasText ? ['Κάνε την εισαγωγή πιο σύντομη', 'Γράψε πιο απλά το συμπέρασμα', 'Άλλαξε το διάστιχο σε 1,5', 'Τι να διορθώσω πρώτα;'] : ['Τι κάνω σε αυτό το βήμα;', 'Πώς βάζω δική μου φωτογραφία;'];
  sg.innerHTML = !m.length && !chatBusy ? sugg.map((t) => `<button class="sec small chatx" data-sg="${esc(t)}">${esc(t)}</button>`).join('') : '';
  sg.querySelectorAll('[data-sg]').forEach((b) => b.onclick = () => chatSend(b.dataset.sg));
  const u = $('#chatUndo'); if (u) u.onclick = (e) => { e.preventDefault(); chatUndoNow(); };
  list.scrollTop = list.scrollHeight;
}
let chatUndoFn = null;
function chatUndoNow() { if (!chatUndoFn) return; const f = chatUndoFn; chatUndoFn = null; f(); const m = chatMsgs(); m.push({ role: 'bot', text: 'Αναιρέθηκε η τελευταία αλλαγή.' }); persist(); chatRefresh(); }
// Αλλαγή σειράς/προσθήκη/διαγραφή ενοτήτων: οι εικόνες και τα υπόλοιπα ακολουθούν τις ενότητες
function reindexSections(order) { // order[newPos] = παλιά θέση ή -1 για νέα
  const imgs = {}; order.forEach((o, n) => { if (o >= 0 && S.chosenImages[o]) imgs[n] = S.chosenImages[o]; });
  S.chosenImages = imgs;
  Object.keys(imgCache).forEach((k) => delete imgCache[k]);
  S.review = null; S.coverage = null; S.slides = []; S.speech = null; S.draft0 = null; pvWork = null;
}
async function applyChatActions(actions) {
  const done = []; if (!actions.length) return { done };
  if (document.body.classList.contains('lib')) return { done, note: 'Άνοιξε πρώτα μια εργασία για να την αλλάξω.' };
  if (busy) return { done, note: 'Τώρα τρέχει μια λειτουργία. Ξαναζήτησέ το όταν τελειώσει για να το εφαρμόσω.' };
  const before = { texts: S.sections.map((x) => x.text || ''), format: S.format ? { ...S.format } : null, title: S.title, step: S.step, struct: JSON.parse(JSON.stringify(S.sections)), imgs: { ...S.chosenImages } };
  let changed = false, goStep = null, structural = false, rebuild = false; let toWrite = []; const skipped = [];
  // Η ενότητα προσδιορίζεται με τον αριθμό που βλέπει ο χρήστης (από 1) ή με τον τίτλο· ανεκτικά σε λάθος αρίθμηση
  const secIdx = (a, key = 'index') => {
    const n = Math.round(Number(a[key])); if (Number.isFinite(n) && n >= 1 && n <= S.sections.length) return n - 1;
    const h = String(a.heading || '').toLowerCase().trim(); if (h) { const i = S.sections.findIndex((x) => String(x.heading).toLowerCase().includes(h) || h.includes(String(x.heading).toLowerCase())); if (i >= 0) return i; }
    return -1;
  };
  for (const a of actions) {
    if (!a || typeof a !== 'object') continue;
    if (a.type === 'edit_section') {
      const ei = secIdx(a), sec = S.sections[ei], t = String(a.text || '').trim();
      if (!sec) { skipped.push(`δεν βρήκα την ενότητα ${a.index} (η εργασία έχει ${S.sections.length})`); continue; }
      const oldW = wordCount(sec.text), newW = wordCount(t);
      if (!sec.text) { skipped.push(`η ενότητα ${ei + 1} δεν έχει γραφτεί ακόμα`); continue; }
      if (newW < 8 || (oldW > 120 && newW < oldW * 0.12)) { skipped.push(`η νέα εκδοχή της ενότητας ${ei + 1} ήταν σχεδόν κενή, δεν την εφάρμοσα`); continue; }
      sec.text = t; changed = true; done.push(`Άλλαξα την ενότητα ${ei + 1} «${sec.heading}»`);
    } else if (a.type === 'replace') {
      const f = String(a.find || ''); if (f.length < 2) continue;
      let n = 0; S.sections.forEach((sec) => { if (sec.text && sec.text.includes(f)) { n += sec.text.split(f).length - 1; sec.text = sec.text.split(f).join(String(a.replace ?? '')); } });
      if (n) { changed = true; done.push(`Αντικατέστησα «${f.slice(0, 40)}» (${n} φορ${n === 1 ? 'ά' : 'ές'})`); } else skipped.push(`δεν βρήκα το «${f.slice(0, 40)}»`);
    } else if (a.type === 'format') {
      const ch = a.changes || {}, out = {};
      for (const [k, v] of Object.entries(ch)) {
        if (CHAT_NUM[k]) { const n = Number(v); if (Number.isFinite(n) && n >= CHAT_NUM[k][0] && n <= CHAT_NUM[k][1]) out[k] = n; }
        else if (k === 'font') { const f = FMT_FONTS.find((x) => x.toLowerCase() === String(v).toLowerCase()); if (f) out[k] = f; else skipped.push(`η γραμματοσειρά «${v}» δεν υπάρχει στη λίστα`); }
        else if (k === 'align') { if (v === 'justify' || v === 'left') out[k] = v; }
        else if (k === 'pageNumbers' || k === 'blackHeadings') out[k] = !!v;
        else if (k === 'palette') { if (FMT_PAL[v]) out[k] = v; }
        else if (k === 'coverStyle') { if (FMT_COV[v]) out[k] = v; }
      }
      if (Object.keys(out).length) { S.format = { ...getFmt(), ...out }; changed = true; done.push('Άλλαξα τη μορφοποίηση: ' + Object.entries(out).map(([k, v]) => `${({ font: 'γραμματοσειρά', size: 'μέγεθος', lineSpacing: 'διάστιχο', align: 'στοίχιση', indent: 'εσοχή', pageNumbers: 'αρίθμηση σελίδων', blackHeadings: 'μαύροι τίτλοι', palette: 'χρώματα', coverStyle: 'εξώφυλλο' })[k] || 'περιθώριο'} → ${typeof v === 'boolean' ? (v ? 'ναι' : 'όχι') : (k === 'align' ? (v === 'justify' ? 'πλήρης' : 'αριστερή') : (k === 'palette' ? FMT_PAL[v].name : (k === 'coverStyle' ? FMT_COV[v].name : v)))}`).join(', ')); }
    } else if (a.type === 'title') {
      const t = String(a.text || '').trim(); if (t.length > 3 && t.length < 200) { S.title = t; changed = true; done.push('Άλλαξα τον τίτλο'); }
    } else if (a.type === 'add_section') {
      const h = String(a.heading || '').trim(); if (h.length < 3) { skipped.push('η νέα ενότητα δεν είχε τίτλο'); continue; }
      const pos = Math.min(S.sections.length, Math.max(0, Math.round(Number(a.index) || S.sections.length + 1) - 1));
      const order = S.sections.map((_, i) => i); order.splice(pos, 0, -1);
      S.sections.splice(pos, 0, { heading: h, points: Array.isArray(a.points) ? a.points.map(String).slice(0, 6) : [], imageQuery: '', imageQuery2: '', diagramIdea: '', text: '' });
      reindexSections(order); structural = true; changed = true; toWrite.push(pos); done.push(`Πρόσθεσα την ενότητα ${pos + 1} «${h}»`);
    } else if (a.type === 'remove_section') {
      const i = secIdx(a); if (i < 0) { skipped.push(`δεν βρήκα την ενότητα ${a.index} για διαγραφή`); continue; }
      if (S.sections.length <= 1) { skipped.push('δεν γίνεται να διαγραφεί η μοναδική ενότητα'); continue; }
      const h = S.sections[i].heading; const order = S.sections.map((_, k) => k); order.splice(i, 1); S.sections.splice(i, 1);
      toWrite = toWrite.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)); reindexSections(order); structural = true; changed = true; done.push(`Διέγραψα την ενότητα «${h}»`);
    } else if (a.type === 'move_section') {
      const f = secIdx(a, 'from'), t = secIdx(a, 'to'); if (f < 0 || t < 0 || f === t) { skipped.push('δεν κατάλαβα ποια ενότητα να μετακινηθεί και πού'); continue; }
      const order = S.sections.map((_, k) => k); const [o] = order.splice(f, 1); order.splice(t, 0, o); const [s0] = S.sections.splice(f, 1); S.sections.splice(t, 0, s0);
      toWrite = toWrite.map((x) => order.indexOf(x)); reindexSections(order); structural = true; changed = true; done.push(`Μετέφερα την ενότητα «${s0.heading}» στη θέση ${t + 1}`);
    } else if (a.type === 'rename_section') {
      const i = secIdx(a), h = String(a.heading || '').trim(); if (i < 0 || h.length < 3 || h.toLowerCase() === String(a.heading_old || '').toLowerCase()) { skipped.push('δεν κατάλαβα ποια ενότητα να μετονομαστεί'); continue; }
      S.sections[i].heading = h; changed = true; structural = true; done.push(`Μετονόμασα την ενότητα ${i + 1} σε «${h}»`);
    } else if (a.type === 'write_section') {
      const i = secIdx(a); if (i < 0) { skipped.push(`δεν βρήκα την ενότητα ${a.index} για να τη γράψω`); continue; }
      if (!toWrite.includes(i)) toWrite.push(i); changed = true; structural = true; done.push(`Έγραψα από την αρχή την ενότητα ${i + 1} «${S.sections[i].heading}»`);
    } else if (a.type === 'rebuild') {
      rebuild = true; changed = true; structural = true; done.push('Ξαναέφτιαξα το περίγραμμα και ξανάγραψα όλες τις ενότητες');
    } else if (a.type === 'goto') { const n = +a.step; if (n >= 0 && n <= 5 && n <= (S.maxStep || 0)) goStep = n; else skipped.push('δεν έχεις φτάσει ακόμα σε αυτό το βήμα'); }
  }
  if (changed) {
    if (done.some((d) => /ενότητα|Αντικατέστησα/.test(d))) { pushUndo(); S.slides = []; S.speech = null; }
    chatUndoFn = () => {
      if (structural) { S.sections = JSON.parse(JSON.stringify(before.struct)); S.chosenImages = before.imgs; Object.keys(imgCache).forEach((k) => delete imgCache[k]); S.review = null; S.slides = []; S.speech = null; pvWork = null; }
      else S.sections.forEach((x, i) => { if (before.texts[i] !== undefined) x.text = before.texts[i]; });
      S.format = before.format; S.title = before.title; S.slides = []; S.speech = null; persist(); render();
    };
    // Οι ενέργειες που θέλουν γράψιμο γίνονται ΑΛΗΘΙΝΑ εδώ, με αναφορά αν κάποια αποτύχει
    if (rebuild || toWrite.length) {
      try {
        if (rebuild) { await outlineCore(); toWrite = S.sections.map((_, i) => i); }
        await parallel(toWrite, PAR, async (i) => { try { await writeSection(i); } catch (e) { skipped.push(`η ενότητα ${i + 1} δεν γράφτηκε (${String((e && e.message) || e).slice(0, 80)})`); const k = done.findIndex((d) => d.includes('ενότητα ' + (i + 1))); if (k >= 0) done.splice(k, 1); } });
      } catch (e) { skipped.push('το ξαναγράψιμο απέτυχε: ' + String((e && e.message) || e).slice(0, 100)); done.length = 0; }
    }
    persist();
    if (goStep !== null) go(goStep); else render();
  } else if (goStep !== null) go(goStep);
  return { done, note: skipped.length ? 'Δεν έγιναν: ' + skipped.join(' · ') + '.' : '' };
}
async function chatSend(text) {
  const ta = $('#chatIn'); const t = String(text !== undefined ? text : ta.value).trim();
  if (!t || chatBusy) return;
  ta.value = ''; ta.style.height = 'auto';
  const m = chatMsgs(); m.push({ role: 'user', text: t }); chatUndoFn = null; chatBusy = true; chatRefresh();
  try {
    const r = await window.api.call('chat:send', { messages: m.map((x) => ({ role: x.role, text: x.text })), context: chatCtx() });
    if (!r.ok) throw new Error(r.error);
    histSrc = 'το τσατ'; const ap = await applyChatActions(r.data.actions || []);
    const asked = (r.data.actions || []).length > 0;
    const reply = asked && !ap.done.length ? 'Δεν κατάφερα να το εφαρμόσω, οπότε δεν άλλαξε τίποτα.' + (ap.note ? '\n\n' + ap.note : '') + '\n\nΑν θέλεις να αλλάξεις τις ενότητες, πήγαινε στο βήμα «Περίγραμμα» και φτιάξε το ξανά.' : (asked && ap.note ? 'Έγιναν: ' + ap.done.join(' · ') + '.\n\n' + ap.note : r.data.reply + (ap.note ? '\n\n' + ap.note : ''));
    m.push({ role: 'bot', text: reply, done: ap.done, canUndo: ap.done.length > 0 });
  } catch (e) {
    m.push({ role: 'bot', text: '⚠ ' + friendly(e.message || e) });
  }
  chatBusy = false; while (m.length > 40) m.shift();
  if (!document.body.classList.contains('lib')) persist();
  chatRefresh();
  if (!chatOpen) $('#chatDot').classList.remove('hidden');
}

/* ---------- Ρυθμίσεις ---------- */
async function openSettings(msg) {
  settings = (await window.api.call('settings:get')).data || settings;
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9';
  d.innerHTML = `<div class="card" style="width:640px;max-height:90vh;overflow:auto;margin:0">
    <h1>Ρυθμίσεις</h1>${msg ? `<div class="warn">${esc(msg)}</div>` : ''}
    <label>Κλειδί Gemini (δωρεάν)</label><input type="password" id="sKey" value="${esc(settings.apiKey)}" placeholder="AIza…">
    <p class="hint">Πώς το παίρνεις: άνοιξε <a href="https://aistudio.google.com/apikey" target="_blank">aistudio.google.com/apikey</a>, συνδέσου με λογαριασμό Google και πάτα «Create API key». Αντίγραψέ το εδώ.</p>
    <button class="sec" id="sTest">Δοκιμή κλειδιού</button> <span id="sRes"></span>
    <h2>Ύφος γραφής</h2>
    <label>Επίπεδο</label><select id="sLevel"><option>ΣΑΕΚ (απλό και πρακτικό)</option><option>Πιο επίσημο / ακαδημαϊκό</option><option>Πολύ απλό</option></select>
    <label>Δείγμα δικού σου κειμένου (προαιρετικό, 1-2 παράγραφοι)</label><div class="row" style="margin:4px 0"><button class="sec small" id="sFile" style="flex:0 0 auto">📄 Φόρτωσε παλιά εργασία μου (Word/PDF)</button><span class="hint" id="sFileInfo" style="flex:1"></span></div><textarea id="sSample" placeholder="Επικόλλησε κείμενο που έχεις γράψει εσύ, ώστε οι εργασίες να μοιάζουν με το δικό σου ύφος">${esc(settings.styleSample || '')}</textarea>
    <button class="sec" id="sStyle">Μάθε το ύφος μου</button>
    ${settings.styleCard ? `<p class="hint"><b>Ύφος που κρατάω:</b> ${esc(settings.styleCard)}</p>` : ''}
    <h2>Εμφάνιση και ασφάλεια</h2>
    <label class="chk"><input type="checkbox" id="sBig" ${settings.bigFont ? 'checked' : ''}> Μεγάλα γράμματα</label>
    <div class="row" style="align-items:center"><span class="hint" style="flex:1">Αντίγραφο ασφαλείας: ${settings.backupDir ? '<b>' + esc(settings.backupDir) + '</b>' : 'δεν έχει οριστεί'}</span><button class="sec" id="sBk" style="flex:0 0 auto">Διάλεξε φάκελο (π.χ. OneDrive)</button></div>
    <details><summary>Για προχωρημένους</summary><label>Μοντέλο Gemini</label><input type="text" id="sModel" value="${esc((settings.model && !/^gemini-2\.5/.test(settings.model)) ? settings.model : 'auto')}"></details>
    <div class="bar"><button class="sec" id="sClose">Κλείσιμο</button><button id="sSave" class="ok">Αποθήκευση</button></div></div>`;
  document.body.appendChild(d);
  $('#sFile', d).onclick = async () => {
    try {
      const r = await call('doc:open', null, 'Διαβάζω την παλιά εργασία σου…'); if (!r) return;
      const t = r.text.replace(/\r/g, ''); const ps = t.split(/\n\s*\n/).map((x) => x.trim()).filter((x) => x.length > 220 && !/^\d+[.)]?\s/.test(x) && !/^\|/.test(x));
      const pick = ps.slice(Math.floor(ps.length * 0.2), Math.floor(ps.length * 0.2) + 4).join('\n\n').slice(0, 3000) || t.slice(0, 3000);
      $('#sSample', d).value = pick; $('#sFileInfo', d).textContent = `Πήρα δείγμα από το «${r.name}». Πάτα «Μάθε το ύφος μου» για να το κρατήσει.`;
    } catch (e) { showErr(e); }
  };
  $('#sLevel', d).value = settings.level || 'ΣΑΕΚ (απλό και πρακτικό)';
  const sv = async () => {
    await window.api.call('settings:set', { apiKey: $('#sKey', d).value.trim(), model: $('#sModel', d).value.trim() || 'auto', level: $('#sLevel', d).value, bigFont: $('#sBig', d).checked });
    document.body.style.zoom = $('#sBig', d).checked ? '1.2' : '1';
    settings = (await window.api.call('settings:get')).data;
  };
  $('#sBk', d).onclick = async () => { const r = await window.api.call('backup:pick'); if (r.ok && r.data) { await sv(); d.remove(); openSettings(); } };
  $('#sClose', d).onclick = () => d.remove();
  $('#sSave', d).onclick = async () => { await sv(); d.remove(); status('Οι ρυθμίσεις αποθηκεύτηκαν.'); };
  $('#sTest', d).onclick = async () => {
    await sv();
    try { const r = await call('gemini:test', { apiKey: $('#sKey', d).value }, 'Δοκιμή…'); $('#sRes', d).textContent = '✅ Λειτουργεί (' + r + ')'; }
    catch (e) { $('#sRes', d).textContent = '❌ ' + e.message; }
  };
  $('#sStyle', d).onclick = async () => {
    await sv();
    const sample = $('#sSample', d).value.trim();
    if (sample.length < 80) { $('#sRes', d).textContent = 'Βάλε μεγαλύτερο δείγμα (τουλάχιστον 2-3 προτάσεις).'; return; }
    try { await call('styleCard', { sample, level: $('#sLevel', d).value }, 'Μαθαίνω το ύφος σου…'); settings = (await window.api.call('settings:get')).data; d.remove(); openSettings(); }
    catch (e) { $('#sRes', d).textContent = '❌ ' + e.message; }
  };
}
$('#btnSettings').onclick = () => openSettings();

/* ---------- Οδηγός ξεκινήματος ---------- */
const KEY_URL = 'https://aistudio.google.com/apikey';
async function openWelcome() {
  settings = (await window.api.call('settings:get')).data || settings;
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9';
  const done = settings.hasKey;
  d.innerHTML = `<div class="card" style="width:680px;max-height:92vh;overflow:auto;margin:0">
    <h1>Καλώς ήρθες στον Βοηθό Εργασιών</h1>
    <p>Σε βοηθάει να φτιάξεις μια εργασία σχολής από την αρχή ως το τέλος: ψάχνει πηγές, γράφει πρόχειρο κείμενο με παραπομπές, το ελέγχει και σου δίνει έτοιμα αρχεία <b>Word</b> και <b>PowerPoint</b>. Εσύ διαβάζεις, διορθώνεις και το κάνεις δικό σου.</p>
    <details open><summary><b>Τι κάνει</b></summary><ul class="hint">
      <li>Βρίσκει πηγές (επιστημονικά άρθρα, επίσημοι φορείς) και τις αξιολογεί.</li>
      <li>Φτιάχνει περίγραμμα και κείμενο με βάση τις οδηγίες του καθηγητή. Μπορείς να φορτώσεις το έγγραφό του.</li>
      <li>Ελέγχει ορθογραφία, ύφος, μήκος και κάλυψη των οδηγιών, και κάνει στοχευμένες διορθώσεις.</li>
      <li>Βάζει φωτογραφίες (ελεύθερες, δικές σου από τον υπολογιστή) και σχεδιαγράμματα.</li>
      <li>Κρατάει κάθε εργασία χωριστά στο «📚 Οι εργασίες μου».</li></ul></details>
    <h2 style="margin-top:14px">Βήμα 1: Πάρε το δωρεάν κλειδί (1 λεπτό)</h2>
    <p class="hint">Το κλειδί είναι ένας κωδικός που επιτρέπει στην εφαρμογή να χρησιμοποιεί την τεχνητή νοημοσύνη της Google. Είναι δωρεάν και δεν θέλει κάρτα.</p>
    <ol>
      <li>Πάτα το κουμπί: <button id="wOpen" style="margin-left:6px">🔑 Άνοιξε τη σελίδα του κλειδιού</button><br><small class="hint">ή αντίγραψε: <a href="${KEY_URL}" target="_blank">${KEY_URL}</a></small></li>
      <li>Συνδέσου με τον λογαριασμό σου Google (Gmail).</li>
      <li>Πάτα <b>«Create API key»</b> (Δημιουργία κλειδιού). Αν σου ζητήσει έργο, διάλεξε «Create API key in new project».</li>
      <li>Θα εμφανιστεί ένας μακρύς κωδικός που ξεκινά με <b>AIza</b>. Πάτα το εικονίδιο αντιγραφής δίπλα του.</li>
      <li>Γύρισε εδώ και επικόλλησέ τον στο πεδίο παρακάτω (δεξί κλικ → Επικόλληση, ή Ctrl+V).</li></ol>
    <div class="row"><input type="password" id="wKey" placeholder="AIza… (επικόλλησε εδώ)" value="${done ? esc(settings.apiKey) : ''}"><button id="wSave" style="flex:0 0 auto">Αποθήκευση και δοκιμή</button></div>
    <div id="wRes" class="hint" style="margin-top:4px">${done ? '✅ Υπάρχει ήδη κλειδί.' : ''}</div>
    <p class="hint">🔒 Το κλειδί μένει μόνο στον δικό σου υπολογιστή. Μην το στέλνεις σε κανέναν. Αν το δωρεάν όριο της ημέρας εξαντληθεί, περίμενε λίγο ή δοκίμασε αύριο.</p>
    <h2 style="margin-top:14px">Βήμα 2: Πώς δουλεύεις</h2>
    <ol class="hint">
      <li><b>Θέμα και οδηγίες:</b> γράψε το θέμα και ό,τι είπε ο καθηγητής, ή πάτα «Φόρτωσε το έγγραφο του καθηγητή».</li>
      <li><b>Μορφή:</b> διάλεξε εξώφυλλο και χρώματα Word, και το λογότυπο της σχολής σου (μία φορά).</li>
      <li><b>⚡ Αυτόματα:</b> κάνει όλα τα στάδια μόνο του. Εσύ περιμένεις (η μπάρα πάνω δείχνει ότι δουλεύει).</li>
      <li><b>Διάβασε και διόρθωσε</b> το κείμενο. Επαλήθευσε ό,τι έχει σήμανση «ΕΛΕΓΧΟΣ».</li>
      <li><b>Φτιάξε τα αρχεία:</b> Word και PowerPoint βγαίνουν στον φάκελο «Έγγραφα → Εργασίες ΣΑΕΚ».</li></ol>
    <p class="hint">Μπορείς να ξαναδείς αυτόν τον οδηγό όποτε θες από το κουμπί «Οδηγός» πάνω δεξιά.</p>
    <div style="text-align:right;margin-top:12px"><button id="wClose">${done ? 'Κλείσιμο' : 'Συνέχεια χωρίς κλειδί (αργότερα)'}</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector('#wOpen').onclick = () => window.open(KEY_URL, '_blank');
  d.querySelector('#wClose').onclick = () => d.remove();
  d.querySelector('#wSave').onclick = async () => {
    const k = d.querySelector('#wKey').value.trim(), res = d.querySelector('#wRes');
    if (!k) { res.textContent = 'Επικόλλησε πρώτα το κλειδί.'; return; }
    if (!/^•/.test(k) && !/^AIza[\w-]{20,}$/.test(k)) { res.textContent = '⚠ Αυτό δεν μοιάζει με κλειδί. Πρέπει να ξεκινά με AIza και να μην έχει κενά. Αντίγραψέ το ξανά ολόκληρο.'; return; }
    try {
      await window.api.call('settings:set', { apiKey: k });
      const r = await call('gemini:test', { apiKey: k }, 'Δοκιμή κλειδιού…');
      settings = (await window.api.call('settings:get')).data;
      res.textContent = '✅ Λειτουργεί (' + r + '). Είσαι έτοιμος!';
      d.querySelector('#wClose').textContent = 'Ξεκινάμε!';
    } catch (e) { res.textContent = '❌ Το κλειδί δεν δούλεψε: ' + (e.message || e) + ' Έλεγξε ότι το αντέγραψες ολόκληρο.'; }
  };
}
$('#btnGuide').onclick = () => openWelcome();
const HELP = [
  'Γράψε το θέμα και ό,τι σου είπε ο εκπαιδευτής. Διάλεξε λογότυπο σχολής μία φορά· θα το θυμάται. Το «⚡ Αυτόματα» κάνει όλα τα στάδια και σε φέρνει στο κείμενο για διάβασμα. Το «Βήμα-βήμα» σε αφήνει να εγκρίνεις κάθε στάδιο.',
  'Εδώ βλέπεις τις πηγές που βρέθηκαν. 🎓 = επιστημονικό άρθρο, 🏛 = επίσημος φορέας, ⚠ = χαμηλή αξιοπιστία. Βγάλε το τικ από όσες δεν θέλεις. Μπορείς να προσθέσεις δικές σου πηγές.',
  'Το περίγραμμα είναι η δομή της εργασίας. Άλλαξε τίτλους, σημεία και σειρά, ζήτησε προτάσεις ή πρόσθεσε δική σου ενότητα. Ο «Τρόπος γραφής» αλλάζει το ύφος της κάθε ενότητας.',
  'Διάβασε το κείμενο. Κάτω από κάθε παράγραφο μπορείς να την ξαναγράψεις πιο απλά, σύντομα, με παράδειγμα ή επίσημα. Ο αυτόματος έλεγχος τρέχει μόνος· οι «ΕΛΕΓΧΟΣ» θέλουν δική σου επαλήθευση.',
  'Έχω διαλέξει φωτογραφίες από ελεύθερες πηγές. Πάτα σε μια εικόνα για να την αλλάξεις ή να την αφαιρέσεις. Το «✨ Σχεδιάγραμμα» φτιάχνει διάγραμμα από το κείμενο.',
  'Πάτα «Φτιάξε τα αρχεία». Θα βρεις Word, PowerPoint, σημειώσεις παρουσίασης και φάκελο βιβλιογραφίας στον φάκελο της εργασίας. Μετά ακολούθησε τη λίστα «Τι μένει να κάνεις».'
];
$('#btnHelp').onclick = () => {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9';
  d.innerHTML = `<div class="card" style="width:560px;margin:0"><h1>Βήμα ${S.step + 1}: ${STEPS[S.step]}</h1><p>${esc(HELP[S.step] || '')}</p><p class="hint">Αν κάτι δεν δουλεύει, στο μήνυμα σφάλματος υπάρχει κουμπί «Αντιγραφή αναφοράς προβλήματος».</p><div class="bar"><span></span><button id="hc">Κατάλαβα</button></div></div>`;
  document.body.appendChild(d); d.querySelector('#hc').onclick = () => d.remove();
};

/* ---------- Εκκίνηση ---------- */
(async () => {
  settings = (await window.api.call('settings:get')).data || settings;
  try { const fd = (await window.api.call('format:defaults')).data; if (fd) { FMT_DEF = fd.defaults; FMT_FONTS = fd.fonts; FMT_PAL = fd.palettes || FMT_PAL; FMT_COV = fd.covers || FMT_COV; } } catch {}
  document.body.style.zoom = settings.bigFont ? '1.2' : '1';
  chatBuild();
  startScreen().then(() => { try { batchResume(); } catch {} });
})();
async function startScreen() {
  const list = (await window.api.call('works:list')).data || [];
  const old = (await window.api.call('projects:list')).data || [];
  if (list.length || old.length) await showLibrary(); else { newWork(); render(); }
  if (!settings.hasKey) openWelcome();
}

/* ---------- Οι εργασίες μου ---------- */
const workStatus = (m) => (m.built ? '<span class="tag ok">✅ Αρχεία έτοιμα</span>' : `<span class="tag">Βήμα ${m.step + 1} από ${STEPS.length} · ${STEPS[m.step] || ''}</span>`);
async function showLibrary() {
  await flush();
  document.body.classList.add('lib'); chatRefresh();
  const list = (await window.api.call('works:list')).data || [];
  const old = (await window.api.call('projects:list')).data || [];
  const titleOf = (id) => { const m = list.find((x) => x.id === id); return m ? m.title : ''; };
  const card = (m) => `<div class="card work" data-w="${m.id}"><div class="info1"><div class="ttl" data-t="${m.id}">${esc(m.title)}</div>
      <div class="sub">${m.course ? esc(m.course) + ' · ' : ''}τελευταία αλλαγή ${new Date(m.updatedAt).toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short' })}</div>
      <div class="mini">${STEPS.map((_, i) => `<i class="${m.built || i <= m.step ? 'd' : ''}"></i>`).join('')}</div>
      <div style="margin-top:6px">${workStatus(m)}${m.words ? `<span class="tag">${m.words.toLocaleString('el-GR')} λέξεις</span>` : ''}${m.sources ? `<span class="tag">${m.sources} πηγές</span>` : ''}${m.basedOn && titleOf(m.basedOn) ? `<span class="tag">βελτίωση της «${esc(titleOf(m.basedOn))}»</span>` : ''}</div></div>
      <div class="acts"><button data-o="${m.id}">Άνοιγμα</button><button class="sec small" data-d="${m.id}" title="Φτιάχνει αντίγραφο για να το βελτιώσεις, χωρίς να πειράξεις την αρχική">Αντίγραφο για βελτίωση</button><button class="sec small" data-r="${m.id}">Μετονομασία</button><button class="ghost" data-x="${m.id}" title="Διαγραφή">Διαγραφή</button></div></div>`;
  view.innerHTML = `<h1>Οι εργασίες μου</h1><p class="hint">Κάθε εργασία έχει δικό της χώρο: θέμα, έρευνα, κείμενο και φωτογραφίες. Άνοιξε μια εργασία για να συνεχίσεις από εκεί που έμεινες. Για να βελτιώσεις μια έτοιμη εργασία χωρίς να την χαλάσεις, φτιάξε «Αντίγραφο για βελτίωση».</p>
    <div class="row" style="align-items:center;gap:10px"><button id="newW" style="flex:0 0 auto">＋ Νέα εργασία</button>${list.length > 4 ? '<input type="text" id="wq" placeholder="Αναζήτηση εργασίας…" style="max-width:320px">' : ''}</div>
    <div id="wl">${list.length ? list.map(card).join('') : '<p class="hint">Δεν έχεις ακόμα εργασίες. Πάτα «Νέα εργασία».</p>'}</div>
    ${old.length ? `<details style="margin-top:14px"><summary>Παλιότερες εργασίες που έχουν γίνει αρχεία (${old.length})</summary>${old.map((p, i) => `<div class="card"><b>${esc(p.name)}</b><br><small>${esc(p.course)} · τελευταία αλλαγή ${new Date(p.mtime).toLocaleDateString('el-GR')}</small><br><button class="sec small" data-po="${i}" style="margin-top:6px">Συνέχεια / επεξεργασία</button> <button class="sec small" data-pf="${i}">Άνοιγμα φακέλου</button></div>`).join('')}</details>` : ''}`;
  $('#newW').onclick = () => { newWork(); render(); };
  const q = $('#wq'); if (q) q.oninput = () => { const t = q.value.toLowerCase(); view.querySelectorAll('[data-w]').forEach((c) => { c.style.display = c.textContent.toLowerCase().includes(t) ? '' : 'none'; }); };
  view.querySelectorAll('[data-o]').forEach((b) => b.onclick = async () => { try { await openWork(b.dataset.o); } catch (e) { showErr(e); } });
  view.querySelectorAll('[data-d]').forEach((b) => b.onclick = async () => { try { const r = await window.api.call('works:duplicate', { id: b.dataset.d }); if (!r.ok) throw new Error(r.error); await openWork(r.data, 3); status('Φτιάχτηκε αντίγραφο για βελτίωση. Η αρχική εργασία έμεινε όπως ήταν.'); } catch (e) { showErr(e); } });
  view.querySelectorAll('[data-x]').forEach((b) => b.onclick = async () => { const m = list.find((x) => x.id === b.dataset.x); if (!confirm(`Να διαγραφεί οριστικά η εργασία «${m ? m.title : ''}»; Δεν γίνεται επαναφορά (τα αρχεία Word/PowerPoint που έχεις φτιάξει μένουν στον φάκελό τους).`)) return; await window.api.call('works:delete', b.dataset.x); if (S.workId === b.dataset.x) newWork(); showLibrary(); });
  view.querySelectorAll('[data-r]').forEach((b) => b.onclick = () => {
    const id = b.dataset.r, t = view.querySelector(`[data-t="${id}"]`), m = list.find((x) => x.id === id);
    t.innerHTML = `<input type="text" id="rnI" value="${esc(m.title)}" style="max-width:380px"> <button class="small" id="rnOk">Αποθήκευση</button>`;
    $('#rnI').focus();
    const save = async () => { await window.api.call('works:rename', { id, title: $('#rnI').value }); if (S.workId === id) S.title = $('#rnI').value.trim() || S.title; showLibrary(); };
    $('#rnOk').onclick = save; $('#rnI').onkeydown = (e) => { if (e.key === 'Enter') save(); };
  });
  view.querySelectorAll('[data-po]').forEach((b) => b.onclick = async () => { try { const st = await window.api.call('projects:load', old[+b.dataset.po]); if (!st.ok) throw new Error(st.error); newWork(); S = { ...S, ...st.data, step: 3, workId: S.workId }; await flush(); render(); } catch (e) { showErr(e); } });
  view.querySelectorAll('[data-pf]').forEach((b) => b.onclick = () => window.api.call('open:folder', { folder: old[+b.dataset.pf].folder }));
}
$('#btnWorks').onclick = () => { if (busy) return status('Περίμενε να τελειώσει η τρέχουσα λειτουργία.'); showLibrary(); };

// Κουμπί ενημέρωσης
$('#btnUpdate').onclick = async () => {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:9';
  d.innerHTML = '<div class="card" style="width:520px;margin:0"><h1>Ενημέρωση εφαρμογής</h1><p id="uMsg">Ψάχνω για νέα έκδοση…</p><div class="bar"><span></span><button id="uGo" class="hidden">Ενημέρωσε τώρα</button><button id="uClose" class="sec">Κλείσιμο</button></div></div>';
  document.body.appendChild(d);
  const msg = d.querySelector('#uMsg'), go = d.querySelector('#uGo');
  d.querySelector('#uClose').onclick = () => d.remove();
  window.api.onUpdate((u) => {
    if (u.type === 'progress') msg.textContent = 'Κατεβαίνει η νέα έκδοση… ' + u.percent + '%';
    if (u.type === 'ready') { msg.textContent = 'Η νέα έκδοση κατέβηκε. Η εφαρμογή θα κλείσει και θα ανοίξει ξανά ενημερωμένη (αν έχεις μισή εργασία, αποθηκεύεται αυτόματα ως πρόχειρο).'; go.textContent = 'Επανεκκίνηση τώρα'; go.classList.remove('hidden'); go.onclick = () => window.api.call('update:install'); }
    if (u.type === 'error') { msg.textContent = 'Δεν ολοκληρώθηκε η ενημέρωση: ' + u.message + ' Μπορείς να κατεβάσεις τον εγκαταστάτη από το GitHub (Releases).'; go.classList.add('hidden'); }
  });
  const r = await window.api.call('update:check');
  if (!r.ok) { msg.textContent = 'Δεν μπόρεσα να ελέγξω (έλεγξε το ίντερνετ). ' + r.error; return; }
  const x = r.data;
  if (x.dev) { msg.textContent = 'Η ενημέρωση δουλεύει μόνο στην εγκατεστημένη εφαρμογή.'; return; }
  if (!x.available) { msg.textContent = 'Έχεις ήδη την τελευταία έκδοση (' + x.current + ').'; return; }
  msg.textContent = 'Υπάρχει νέα έκδοση ' + x.latest + ' (εσύ έχεις την ' + x.current + ').';
  go.classList.remove('hidden');
  go.onclick = async () => { go.classList.add('hidden'); msg.textContent = 'Κατεβαίνει… 0%'; const dl = await window.api.call('update:download'); if (!dl.ok) msg.textContent = 'Σφάλμα: ' + dl.error; };
};

// Αθόρυβος έλεγχος κατά την εκκίνηση: αν υπάρχει νέα έκδοση, το κουμπί το δείχνει
setTimeout(async () => {
  try { const r = await window.api.call('update:check'); if (r.ok && r.data && r.data.available) { const b = $('#btnUpdate'); b.textContent = '🔄 Νέα έκδοση ' + r.data.latest + ' — πάτα εδώ'; b.style.background = '#f5b301'; b.style.color = '#1f3a5f'; } } catch {}
}, 4000);


/* ---------- Εξαγωγή για βελτίωση (αρχείο που ανεβάζεις στη συνομιλία με το Claude) ---------- */
async function exportForReview() {
  const p = settings.profile || {}; const sec = (i) => (S.sections[i] ? S.sections[i].heading : '#' + i);
  const L = []; const h = histSummary();
  L.push(`# Εξαγωγή για βελτίωση — Βοηθός Εργασιών`, `Ημερομηνία: ${new Date().toLocaleString('el-GR')}`, '(Δεν περιλαμβάνονται κλειδιά API ούτε το όνομά σου, ο εκπαιδευτής και η σχολή.)', '');
  L.push('## 1. Οι εντολές που δόθηκαν', `- Θέμα: ${S.topic || ''}`, `- Τίτλος: ${S.title || ''}`, `- Μάθημα: ${p.course || ''} · Ειδικότητα: ${p.specialty || ''}`,
    `- Σελίδες: ${S.pages} · Διαφάνειες: ${S.slideCount} · Λεπτά παρουσίασης: ${S.minutes}`, `- Αρχεία: ${[S.wantWord ? 'Word' : '', S.wantPpt ? 'PowerPoint' : '', S.wantPdf ? 'PDF' : ''].filter(Boolean).join(', ')}`,
    `- Τρόπος τελικού ελέγχου: ${S.polishMode || 'balanced'} · Αυστηρότητα επαναλήψεων: ${S.repeatLevel || 'normal'}`, '', '### Οδηγίες εκπαιδευτή', S.instructions || '(καμία)', '', '### Δική μου εμπειρία / στοιχεία', S.myNotes || '(κανένα)', '');
  if ((S.briefSummary || []).length) L.push('### Απαιτήσεις που αναγνωρίστηκαν', ...S.briefSummary.map((x) => '- ' + x), '');
  if ((S.chat || []).length) { L.push('### Συνομιλία με τον βοηθό', ...S.chat.slice(-40).map((m) => `- **${m.role === 'user' || m.who === 'me' ? 'Εγώ' : 'Βοηθός'}:** ${String(m.text || m.content || '').slice(0, 600)}`), ''); }
  L.push('## 2. Πηγές', ...S.sources.map((x, i) => `[${i + 1}] ${x.use ? '' : '(δεν χρησιμοποιήθηκε) '}${x.kind || ''} — ${x.title || ''} — ${x.uri || ''}`), '');
  L.push('## 3. Περίγραμμα', ...S.sections.map((x, i) => `${i + 1}. ${x.heading}`), '');
  L.push('## 4. Αλλαγές που έγιναν');
  L.push(`- Κύκλοι τελικού ελέγχου: ${S.rounds || 0} · Χρόνος δουλειάς: ~${h.mins} λεπτά · Λέξεις που έγραψα εγώ: ${h.typed} · της εφαρμογής: ${h.gen}`);
  if (S.grade) L.push(`- Εκτίμηση βαθμού: ${S.grade.score}${(S.gradeHist || []).length ? ' (ιστορικό: ' + S.gradeHist.map((g) => g.score).join(' → ') + ')' : ''}`);
  if ((S.fixLog || []).length) { L.push('', '### Προβλήματα που βρέθηκαν και στάλθηκαν για διόρθωση (ανά κύκλο)'); S.fixLog.forEach((f) => L.push(`- κύκλος ${f.r} · ${sec(f.s)} · ${f.c}${f.v ? ' (' + f.v + ')' : ''}: ${f.p}${f.q ? ' — «' + f.q + '»' : ''}`)); }
  const open = (S.review || []).filter((x) => x.on);
  if (open.length) { L.push('', '### Ανοιχτά σημεία ελέγχου αυτή τη στιγμή'); open.forEach((x) => L.push(`- ${sec(x.sectionIndex)} · ${x.category}: ${x.problem}`)); }
  const chg = S.sections.map((x, i) => [i, (S.draft0 || [])[i], x.text]).filter(([, a, b]) => a && a !== b);
  if (chg.length) { L.push('', '### Ενότητες που άλλαξαν στον τελικό έλεγχο (πριν)'); chg.forEach(([i, a]) => L.push('', `#### ${i + 1}. ${sec(i)} — ΠΡΙΝ`, a)); }
  if ((h.h || []).length) { L.push('', '### Ιστορικό ενεργειών'); h.h.slice(-80).forEach((x) => L.push(`- ${new Date(x.t).toLocaleTimeString('el-GR')} ${x.k}${x.s !== undefined ? ' · ' + sec(x.s) : ''}${x.a ? ' +' + x.a : ''}${x.d ? ' −' + x.d : ''}`)); }
  L.push('', '### Αρχείο καταγραφής της εφαρμογής (τελευταίες γραμμές)', ...feed.slice(-120).map((f) => `${f.t} ${f.m}`), '');
  L.push('## 5. Το κείμενο της εργασίας (τελική μορφή)'); S.sections.forEach((x, i) => L.push('', `### ${i + 1}. ${x.heading}`, x.text || '(κενό)'));
  const r = await window.api.call('export:make', { name: S.title || S.topic || 'εργασία', text: L.join('\n') });
  if (r.ok) status('📤 Το αρχείο εξαγωγής δημιουργήθηκε: ' + r.data.file + ' — ανέβασέ το στη συνομιλία με το Claude.'); else showErr(new Error(r.error));
}
$('#btnExport').onclick = () => { if (!(S.sections || []).length && !S.topic) return showErr(new Error('Δεν υπάρχει ακόμα εργασία για εξαγωγή.')); exportForReview(); };
