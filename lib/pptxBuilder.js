const PptxGenJS = require('pptxgenjs');
const { fit } = require('./common');

const NAVY = '1F3A5F', ACCENT = '2E86AB', LIGHT = 'E8F1F8', TEXT = '222222', FONT = 'Calibri';

async function buildPptx(data, outPath) {
  const { title, profile, slides, sources, images, date, logo, sections, courseFiles } = data;
  const p = new PptxGenJS();
  p.layout = 'LAYOUT_WIDE'; // 13.33 x 7.5
  p.title = title;
  p.author = profile.name || 'Σπουδαστής';
  const logoData = logo ? `${logo.mime};base64,${logo.buffer.toString('base64')}` : null;
  let num = 1;
  const pageNo = (sl) => { num++; sl.addText(String(num), { x: 12.3, y: 7.05, w: 0.7, h: 0.3, fontSize: 12, color: '888888', align: 'right', fontFace: FONT }); };
  const header = (sl, text) => {
    sl.background = { color: 'FFFFFF' };
    sl.addShape(p.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 1.15, fill: { color: NAVY } });
    if (logoData) {
      const d = fit(logo.w, logo.h, 1.5, 0.75, true);
      sl.addShape(p.ShapeType.roundRect, { x: 12.95 - d.w - 0.2, y: 0.13, w: d.w + 0.2, h: d.h + 0.2, fill: { color: 'FFFFFF' }, rectRadius: 0.08 });
      sl.addImage({ data: logoData, x: 12.95 - d.w - 0.1, y: 0.23, w: d.w, h: d.h });
    }
    sl.addText(text, { x: 0.6, y: 0.1, w: logoData ? 10.4 : 12.1, h: 0.95, fontFace: FONT, fontSize: 30, bold: true, color: 'FFFFFF', valign: 'middle', fit: 'shrink' });
  };

  // 1. Τίτλος
  const s0 = p.addSlide();
  s0.background = { color: NAVY };
  if (logoData) {
    const d = fit(logo.w, logo.h, 2.6, 1.3, true);
    s0.addShape(p.ShapeType.roundRect, { x: 0.7, y: 0.5, w: d.w + 0.3, h: d.h + 0.3, fill: { color: 'FFFFFF' }, rectRadius: 0.1 });
    s0.addImage({ data: logoData, x: 0.85, y: 0.65, w: d.w, h: d.h });
  }
  s0.addText(title, { x: 0.8, y: 2.0, w: 11.7, h: 1.9, fontFace: FONT, fontSize: 38, bold: true, color: 'FFFFFF', valign: 'middle', fit: 'shrink' });
  s0.addShape(p.ShapeType.rect, { x: 0.8, y: 4.0, w: 2.2, h: 0.07, fill: { color: ACCENT } });
  const lines = [
    { text: profile.name || '[Ονοματεπώνυμο]', options: { bold: true, fontSize: 22, color: profile.name ? 'FFFFFF' : 'FFD54F', breakLine: true } },
    { text: [profile.school || '[ΣΑΕΚ]', profile.specialty].filter(Boolean).join(' · '), options: { fontSize: 18, color: profile.school ? 'D6E4F0' : 'FFD54F', breakLine: true } },
    { text: [profile.course, profile.instructor ? 'Εκπαιδευτής: ' + profile.instructor : ''].filter(Boolean).join(' · '), options: { fontSize: 18, color: 'D6E4F0', breakLine: true } },
    { text: date, options: { fontSize: 16, color: 'B9CFE4' } }
  ];
  s0.addText(lines, { x: 0.8, y: 4.25, w: 11.7, h: 2.4, fontFace: FONT, valign: 'top', paraSpaceAfter: 4 });

  // 2. Περιεχόμενα
  const agenda = (sections || []).map((s) => s.heading).slice(0, 10);
  if (agenda.length) {
    const sl = p.addSlide(); header(sl, 'Περιεχόμενα'); pageNo(sl);
    const half = Math.ceil(agenda.length / 2);
    [agenda.slice(0, half), agenda.slice(half)].forEach((col, ci) => {
      if (!col.length) return;
      sl.addText(col.map((t, i) => ({ text: `${ci * half + i + 1}.  ${t}`, options: { breakLine: true, paraSpaceAfter: 16 } })),
        { x: 0.8 + ci * 6.2, y: 1.7, w: 5.9, h: 4.8, fontFace: FONT, fontSize: 24, color: TEXT, valign: 'top' });
    });
  }

  // 3. Περιεχόμενο
  slides.forEach((s) => {
    const sl = p.addSlide(); header(sl, s.title); pageNo(sl);
    const img = s.sectionIndex >= 0 ? images[s.sectionIndex] : null;
    const useImg = img && s.showImage;
    const chars = s.bullets.join('').length;
    const size = useImg ? 20 : (chars > 380 ? 22 : 26);
    const hasTake = !!s.takeaway;
    sl.addShape(p.ShapeType.rect, { x: 0.5, y: 1.5, w: 0.07, h: hasTake ? 3.9 : 5.2, fill: { color: ACCENT } });
    sl.addText(s.bullets.map((b) => ({ text: b, options: { bullet: { code: '25A0' }, breakLine: true, paraSpaceAfter: 14 } })),
      { x: 0.75, y: 1.45, w: useImg ? 6.7 : 11.9, h: hasTake ? 4.0 : 5.3, fontFace: FONT, fontSize: size, color: TEXT, valign: 'top', fit: 'shrink' });
    if (useImg) {
      const d = fit(img.w, img.h, 5.2, 3.5, true);
      sl.addImage({ data: `${img.mime};base64,${img.buffer.toString('base64')}`, x: 7.8, y: 1.5, w: d.w, h: d.h });
      sl.addText(img.kind === 'diagram' ? `${img.caption || ''} — σχεδιάγραμμα συγγραφέα` : img.kind === 'own' ? `${img.caption || ''} — φωτογραφία συγγραφέα` : `${img.caption || ''} — ${img.src || 'Wikimedia Commons'}, ${img.author}, ${img.license}`.trim(),
        { x: 7.8, y: 1.5 + d.h + 0.05, w: 5.2, h: 0.5, fontFace: FONT, fontSize: 10, italic: true, color: '666666', valign: 'top' });
    }
    if (hasTake) {
      sl.addShape(p.ShapeType.rect, { x: 0.5, y: 5.65, w: 12.3, h: 1.05, fill: { color: LIGHT }, line: { color: ACCENT, width: 1 } });
      sl.addText([{ text: 'Κρατάμε: ', options: { bold: true, color: ACCENT } }, { text: s.takeaway, options: { bold: true, color: NAVY } }],
        { x: 0.75, y: 5.65, w: 11.9, h: 1.05, fontFace: FONT, fontSize: 22, valign: 'middle', fit: 'shrink' });
    }
    if (s.notes) sl.addNotes(s.notes);
  });

  // 4. Πηγές (πάντα)
  {
    const sl = p.addSlide(); header(sl, 'Πηγές'); pageNo(sl);
    const items = sources.slice(0, 10).map((s, i) => ({ text: s.kind === 'scholar' ? `[${i + 1}] ${(s.authors && s.authors[0]) || ''}${s.authors && s.authors.length > 1 ? ' κ.ά.' : ''} (${s.year || ''}). ${s.title}. ${s.journal || ''}` : `[${i + 1}] ${s.title ? s.title + ' — ' : ''}${s.uri}`, options: { breakLine: true, paraSpaceAfter: 8 } }));
    if (courseFiles && courseFiles.length) items.push({ text: 'Σημειώσεις μαθήματος: ' + courseFiles.join(', '), options: { breakLine: true } });
    if (!items.length) items.push({ text: '[Πρόσθεσε εδώ τις πηγές σου]', options: { color: 'B8860B' } });
    sl.addText(items, { x: 0.7, y: 1.5, w: 11.9, h: 5.3, fontFace: FONT, fontSize: 15, color: TEXT, valign: 'top', fit: 'shrink' });
  }

  // 5. Τέλος
  const e = p.addSlide(); e.background = { color: NAVY };
  e.addText('Ευχαριστώ για την προσοχή σας', { x: 0.8, y: 2.4, w: 11.7, h: 1.2, fontFace: FONT, fontSize: 40, bold: true, color: 'FFFFFF', align: 'center' });
  e.addText('Ερωτήσεις;', { x: 0.8, y: 3.8, w: 11.7, h: 0.9, fontFace: FONT, fontSize: 28, color: 'B9CFE4', align: 'center' });

  await p.writeFile({ fileName: outPath });
  return outPath;
}

module.exports = { buildPptx };
