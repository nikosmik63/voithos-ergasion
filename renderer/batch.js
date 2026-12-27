'use strict';
/* ---------- Βραδινή ουρά: πολλά θέματα, ένα-ένα, αυτόματα ---------- */
let inBatch = false;
let BQ = null; // { items:[{topic,ins,state,workId,folder,files,checks,err,secs}], opts, mode, startAt, common }
const BSTATE = { wait: '⏳ περιμένει', run: '🔄 δουλεύω', done: '✅ έτοιμο', fail: '❌ απέτυχε', skip: '⏹ δεν έγινε' };
const bfmt = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ' ω ' : ''}${Math.floor((s % 3600) / 60)} λ`; };

function batchView() {
  renderNav && renderNav();
  const pm = S.polishMode || 'deep';
  view.innerHTML = `<h1>🌙 Βραδινή ουρά</h1>
  <p class="hint">Γράψε ένα θέμα ανά γραμμή. Αν θέλεις οδηγίες για κάποιο, γράψε <b>θέμα | οδηγίες</b>. Η εφαρμογή θα τα κάνει ένα-ένα (έρευνα, κείμενο, έλεγχος, φωτογραφίες, αρχεία) και το πρωί θα τα βρεις έτοιμα. Χρησιμοποιεί τα στοιχεία σου, το λογότυπο και τις επιλογές (Word / PowerPoint / PDF, σελίδες) που έχεις τώρα στο βήμα «Θέμα».</p>
  <div class="card"><label>Θέματα (ένα ανά γραμμή)</label><textarea id="bqTopics" rows="8" placeholder="π.χ.&#10;Ασφάλεια και υγιεινή στον χώρο εργασίας&#10;Πρώτες βοήθειες | μέχρι 8 σελίδες, να υπάρχουν παραδείγματα"></textarea>
  <label>Κοινές οδηγίες για όλα (προαιρετικό)</label><textarea id="bqCommon" rows="2" placeholder="π.χ. η μορφοποίηση ή ό,τι ισχύει για όλες τις εργασίες"></textarea>
  <div class="row" style="align-items:center;gap:10px;margin-top:8px"><b>Ποιότητα ελέγχου</b>
   <select id="bqMode" style="flex:0 0 auto;width:auto"><option value="balanced" ${pm === 'balanced' ? 'selected' : ''}>Ισορροπημένος (πιο γρήγορα)</option><option value="deep" ${pm === 'deep' ? 'selected' : ''}>Ενδελεχής (προτείνεται για τη νύχτα)</option></select></div>
  <div class="row" style="align-items:center;gap:10px;margin-top:8px"><b>Ώρα έναρξης</b> <input type="time" id="bqAt" style="flex:0 0 auto;width:auto"> <span class="hint">Άφησέ το κενό για να ξεκινήσει αμέσως.</span></div>
  <p class="hint" id="bqInfo"></p></div>
  <div class="warn">⚠ Για να δουλέψει όλη νύχτα: άφησε <b>ανοιχτή</b> την εφαρμογή, τον υπολογιστή <b>στην πρίζα</b> και με ίντερνετ. Η εφαρμογή ζητά από τα Windows να μην κοιμηθεί ο υπολογιστής, αλλά αν κλείσεις το καπάκι του λάπτοπ μπορεί να κοιμηθεί ανάλογα με τις ρυθμίσεις σου. Τα θέματα γίνονται το ένα μετά το άλλο· ό,τι διορθώνεται μέσα σε κάθε εργασία γίνεται ήδη ταυτόχρονα.</div>
  <div class="row" style="margin-top:8px"><button id="bqStart">🌙 Ξεκίνα την ουρά</button><button class="sec" id="bqBack" style="flex:0 0 auto">← Πίσω</button></div>`;
  const upd = () => {
    const n = batchParse($('#bqTopics').value).length; const per = ($('#bqMode').value === 'deep' ? 25 : 15);
    $('#bqInfo').textContent = n ? `${n} θέματα · χρόνος περίπου ${bfmt(n * per * 60)} (εκτίμηση, εξαρτάται από το όριο χρήσης του Gemini).` : '';
  };
  $('#bqTopics').oninput = upd; $('#bqMode').onchange = upd;
  $('#bqBack').onclick = () => render();
  $('#bqStart').onclick = async () => {
    const items = batchParse($('#bqTopics').value);
    if (!items.length) return showErr(new Error('Γράψε τουλάχιστον ένα θέμα.'));
    if (!(await window.api.call('logo:get')).data) return showErr(new Error('Διάλεξε πρώτα το λογότυπο της σχολής (βήμα «Θέμα»).'));
    if (!settings.hasKey) return openWelcome();
    if (!(settings.profile || {}).school) return showErr(new Error('Γράψε πρώτα το όνομα της ΣΑΕΚ στα στοιχεία σου (βήμα «Θέμα»).'));
    if (!S.wantWord && !S.wantPpt) return showErr(new Error('Διάλεξε Word ή PowerPoint στο βήμα «Θέμα».'));
    const o = {}; ['pages', 'slideCount', 'minutes', 'wantWord', 'wantPpt', 'wantPdf', 'wantGlossary', 'repeatLevel'].forEach((k) => { o[k] = S[k]; });
    if (S.format) o.format = JSON.parse(JSON.stringify(S.format));
    let startAt = 0;
    if ($('#bqAt').value) { const [h, m] = $('#bqAt').value.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); if (d.getTime() < Date.now() - 60000) d.setDate(d.getDate() + 1); startAt = d.getTime(); }
    BQ = { items: items.map((x) => ({ ...x, state: 'wait' })), opts: o, mode: $('#bqMode').value, startAt, common: $('#bqCommon').value.trim(), created: Date.now() };
    await flush(); batchRun();
  };
}
function batchParse(text) {
  return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => { const [t, ...r] = l.split('|'); return { topic: t.trim(), ins: r.join('|').trim() }; }).filter((x) => x.topic);
}
const bsave = () => { try { window.api.call('batch:save', BQ); } catch {} };

function batchBox() {
  let b = $('#bqBox');
  if (!b) { const sh = document.createElement('div'); sh.id = 'bqShield'; document.body.appendChild(sh); b = document.createElement('div'); b.id = 'bqBox'; document.body.appendChild(b); }
  return b;
}
function batchDraw(msg, finished) {
  const b = batchBox(); b.dataset.msg = msg || ''; const done = BQ.items.filter((x) => x.state === 'done').length;
  const el = (Date.now() - (BQ.runStart || BQ.created)) / 1000;
  b.classList.toggle('mini', !!BQ.mini && !finished);
  b.innerHTML = `<div class="bqCard"><h1>🌙 Βραδινή ουρά</h1>
    <p class="hint">${finished ? 'Τελείωσε.' : msg || ''}</p>
    <div>${BQ.items.map((x, i) => `<div class="bqRow"><span>${i + 1}. ${esc(x.topic)}</span><b>${BSTATE[x.state] || ''}${x.state === 'done' ? ' · ' + bfmt(x.secs || 0) : ''}${x.state === 'fail' ? ' · ' + esc((x.err || '').slice(0, 80)) : ''}</b></div>`).join('')}</div>
    <p class="hint">Έτοιμα ${done} από ${BQ.items.length} · συνολικός χρόνος ${bfmt(el)}</p>
    <div class="row">${finished
      ? `<button id="bqOpenRep">📄 Άνοιγμα αναφοράς</button><button class="sec" id="bqOpenDir">📁 Φάκελος εργασιών</button><button class="sec" id="bqClose">Κλείσιμο</button>`
      : `<button class="sec" id="bqLive">${BQ.mini ? '⬆ Μεγάλη όψη' : '👁 Δες ζωντανά το κείμενο'}</button><button class="sec" id="bqStop">⏹ Σταμάτα μετά το τρέχον θέμα</button>`}</div></div>`;
  if (finished) {
    $('#bqClose').onclick = () => { b.remove(); const sh = $('#bqShield'); if (sh) sh.remove(); render(); };
    $('#bqOpenRep').onclick = () => BQ.report && window.api.call('open:file', { file: BQ.report });
    $('#bqOpenDir').onclick = () => { const f = (BQ.items.find((x) => x.folder) || {}).folder; if (f) window.api.call('open:folder', { folder: f }); };
  } else { $('#bqLive').onclick = () => { BQ.mini = !BQ.mini; pvForceShow(); batchDraw(msg); }; }
  if (!finished) $('#bqStop').onclick = () => { BQ.stop = true; $('#bqStop').disabled = true; $('#bqStop').textContent = 'Θα σταματήσει μόλις τελειώσει το τρέχον θέμα…'; };
}

async function batchOne(it) {
  await flush(); newWork();
  Object.assign(S, BQ.opts, { topic: it.topic, instructions: [BQ.common, it.ins].filter(Boolean).join('\n'), polishMode: BQ.mode, imagesAuto: true });
  it.workId = S.workId; await flush();
  const stage = (t) => batchDraw(`Τώρα: «${it.topic}» — ${t}`);
  stage('οδηγίες'); await autoBrief();
  stage('έρευνα'); await researchCore();
  stage('περίγραμμα'); await outlineCore(); try { await formatCore(); } catch {}
  let n = 0; stage('γράφω το κείμενο');
  await parallel(S.sections.map((_, i) => i), PAR, async (i) => { await writeSection(i); n++; stage(`γράφω το κείμενο (${n}/${S.sections.length})`); });
  stage('τελικός έλεγχος και διορθώσεις'); S.step = 3; await polish();
  stage('φωτογραφίες'); try { await autoImages(); } catch {}
  stage('φτιάχνω τα αρχεία'); const r = await buildCore();
  it.folder = r.folder; it.files = (r.files || []).length; it.checks = (r.checks || []).length;
  await flush();
}

async function batchRun() {
  inBatch = true; inAuto = true; BQ.runStart = Date.now(); bsave(); pvForceShow();
  window.api.call('awake', true);
  try {
    while (BQ.startAt && Date.now() < BQ.startAt && !BQ.stop) {
      batchDraw(`Θα ξεκινήσει στις ${new Date(BQ.startAt).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' })} (σε ${bfmt((BQ.startAt - Date.now()) / 1000)}). Άφησε την εφαρμογή ανοιχτή.`);
      await new Promise((r) => setTimeout(r, 15000));
    }
    BQ.runStart = Date.now();
    for (const it of BQ.items) {
      if (it.state === 'done') continue;
      if (BQ.stop) { it.state = 'skip'; continue; }
      it.state = 'run'; it.err = ''; bsave(); batchDraw('ξεκινάω…');
      const t0 = Date.now();
      for (let tr = 0; tr < 2; tr++) {
        try { await batchOne(it); it.state = 'done'; break; }
        catch (e) {
          it.err = String((e && e.message) || e); it.state = 'fail';
          if (tr === 0 && !BQ.stop) { batchDraw(`Πρόβλημα στο «${it.topic}»: ${it.err.slice(0, 120)} — ξαναδοκιμάζω σε 1 λεπτό…`); await new Promise((r) => setTimeout(r, 60000)); it.state = 'run'; }
        }
      }
      it.secs = (Date.now() - t0) / 1000; bsave();
    }
  } finally {
    window.api.call('awake', false);
    inBatch = false; inAuto = false;
  }
  await batchFinish();
}
async function batchFinish() {
  const ok = BQ.items.filter((x) => x.state === 'done'), bad = BQ.items.filter((x) => x.state === 'fail'), skip = BQ.items.filter((x) => x.state === 'skip' || x.state === 'wait');
  const d = new Date().toLocaleString('el-GR');
  const txt = `# Αναφορά βραδινής ουράς — ${d}\n\n` + `Έτοιμα: ${ok.length} · Απέτυχαν: ${bad.length} · Δεν έγιναν: ${skip.length}\n\n` +
    BQ.items.map((x, i) => `${i + 1}. ${x.topic} — ${x.state === 'done' ? `ΕΤΟΙΜΟ (${bfmt(x.secs || 0)}, ${x.files} αρχεία, ${x.checks} σημεία προς έλεγχο)\n   Φάκελος: ${x.folder}` : x.state === 'fail' ? `ΑΠΕΤΥΧΕ: ${x.err}\n   Η εργασία αποθηκεύτηκε στη λίστα «Οι εργασίες μου» και μπορείς να τη συνεχίσεις από εκεί.` : 'ΔΕΝ ΕΓΙΝΕ (η ουρά σταμάτησε)'}`).join('\n') +
    '\n\nΠριν καταθέσεις κάθε εργασία: διάβασέ την, έλεγξε τα κίτρινα σημεία στο Word και συμπλήρωσε ό,τι λείπει στο εξώφυλλο.\n';
  try { const r = await window.api.call('batch:report', { text: txt }); BQ.report = r.ok ? r.data : null; } catch {}
  BQ.finished = true; window.api.call('batch:clear');
  batchDraw('', true);
  window.api.call('notify', { title: 'Βοηθός Εργασιών', body: `Η βραδινή ουρά τελείωσε: ${ok.length} έτοιμες εργασίες${bad.length ? ', ' + bad.length + ' απέτυχαν' : ''}.` });
}

// Αν η εφαρμογή έκλεισε στη μέση, προσφέρει συνέχεια
async function batchResume() {
  const r = await window.api.call('batch:load'); const q = r.ok && r.data;
  if (!q || !q.items || !q.items.some((x) => x.state !== 'done' && x.state !== 'skip')) return;
  const left = q.items.filter((x) => x.state !== 'done' && x.state !== 'skip');
  if (!confirm(`Η βραδινή ουρά είχε διακοπεί. Έγιναν ${q.items.length - left.length} από ${q.items.length} εργασίες.\n\nΝα συνεχίσω με τις υπόλοιπες ${left.length}; (Όποια είχε διακοπεί στη μέση ξεκινά από την αρχή.)`)) { window.api.call('batch:clear'); return; }
  BQ = q; BQ.stop = false; BQ.startAt = 0; BQ.items.forEach((x) => { if (x.state === 'run' || x.state === 'fail') x.state = 'wait'; });
  batchRun();
}
