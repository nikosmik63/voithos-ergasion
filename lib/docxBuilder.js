const {
  Document, Packer, Paragraph, TextRun, ImageRun, AlignmentType, HeadingLevel, PageBreak,
  Footer, Header, PageNumber, Table, TableRow, TableCell, WidthType, BorderStyle, LevelFormat, TableOfContents
} = require('docx');
const JSZip = require('jszip');
const { blocks, splitMarks, splitBold, fit } = require('./common');
const { normalize } = require('./format');
const { theme } = require('./theme');


// Ρυθμίζονται στην αρχή του buildDocx από τη μορφοποίηση που ζήτησε ο χρήστης (γραμματοσειρά, μέγεθος)
let FONT = 'Arial';
let SIZE = 24; // 12pt, σε μισά του pt

let ACCENT = '1F3A5F';
let TINT = 'D6E4F0', TINT2 = 'F4F7FA';
function runs(text, extra = {}) {
  const out = [];
  splitMarks(text).forEach((p) => {
    if (p.check) { out.push(new TextRun({ text: p.text, font: FONT, size: SIZE, ...extra, highlight: 'yellow', bold: true })); return; }
    splitBold(p.text).forEach((q) => out.push(new TextRun({ text: q.text, font: FONT, size: SIZE, ...extra, ...(q.bold ? { bold: true } : {}), ...(q.italics ? { italics: true } : {}) })));
  });
  return out;
}

function fieldRow(label, value) {
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const borders = { top: none, bottom: { style: BorderStyle.SINGLE, size: 4, color: '999999' }, left: none, right: none };
  const empty = !value || !String(value).trim();
  return new TableRow({
    children: [
      new TableCell({ width: { size: 2800, type: WidthType.DXA }, borders, margins: { top: 80, bottom: 80, left: 60, right: 60 },
        children: [new Paragraph({ children: [new TextRun({ text: label, font: FONT, size: SIZE, bold: true })] })] }),
      new TableCell({ width: { size: 6200, type: WidthType.DXA }, borders, margins: { top: 80, bottom: 80, left: 60, right: 60 },
        children: [new Paragraph({ children: [new TextRun({ text: empty ? '[συμπληρώστε]' : value, font: FONT, size: SIZE, ...(empty ? { highlight: 'yellow' } : {}) })] })] })
    ]
  });
}

async function buildDocx(data, outPath) {
  const { title, profile, sections, sources, images, date } = data;
  // Μορφοποίηση που ζήτησε ο χρήστης (π.χ. από τις οδηγίες του εκπαιδευτή)
  const FMT = normalize(data.format);
  FONT = FMT.font; SIZE = Math.round(FMT.size * 2);
  const TH = theme(FMT.palette); ACCENT = TH.accent; TINT = TH.tint; TINT2 = TH.tint2;
  const LINE = Math.round(FMT.lineSpacing * 240);
  const AFTER = Math.round(FMT.spaceAfter * 20);
  const INDENT = Math.round(FMT.indent * 567);
  const ALIGN = FMT.align === 'justify' ? AlignmentType.JUSTIFIED : AlignmentType.LEFT;
  const HC = FMT.blackHeadings ? '000000' : ACCENT;
  const H1 = SIZE + 8, H2 = SIZE + 2, SMALL = Math.max(14, SIZE - 6), TBL = Math.round(SIZE * 0.875), MID = Math.max(16, SIZE - 2);
  const cm = (v) => Math.round(v * 567);
  const children = [];
  const numRefs = [];
  const numRef = (k) => { const r = 'num' + k + '_' + sIdx; if (!numRefs.includes(r)) numRefs.push(r); return r; };
  let sIdx = 0;
  const sp = (n) => new Paragraph({ spacing: { before: n }, children: [] });

  // Εξώφυλλο
  if (data.logo) {
    const ld = fit(data.logo.w, data.logo.h, 190, 110);
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 },
      children: [new ImageRun({ type: data.logo.type, data: data.logo.buffer, transformation: { width: ld.w, height: ld.h },
        altText: { title: 'Λογότυπο σχολής', description: 'Λογότυπο σχολής', name: 'logo' } })] }));
  }
  // Στυλ εξωφύλλου: classic, modern, band, framed
  const CS = FMT.coverStyle;
  const LEFT = CS === 'modern';
  const al = LEFT ? AlignmentType.LEFT : AlignmentType.CENTER;
  const noB = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  children.push(new Paragraph({ alignment: al, spacing: { before: 600, after: 200 },
    children: [new TextRun({ text: profile.school || '[Όνομα ΣΑΕΚ]', font: FONT, size: 28, bold: true,
      ...(profile.school ? {} : { highlight: 'yellow' }) })] }));
  children.push(new Paragraph({ alignment: al,
    children: [new TextRun({ text: profile.specialty ? 'Ειδικότητα: ' + profile.specialty : '', font: FONT, size: SIZE })] }));
  children.push(sp(CS === 'band' || CS === 'framed' ? 1400 : 1800));
  const band0 = () => CS === 'band' || CS === 'framed';
  const courseP = (color) => new Paragraph({ alignment: band0() ? AlignmentType.CENTER : al, spacing: { before: 160 },
    children: [new TextRun({ text: profile.course ? 'Μάθημα: ' + profile.course : '', font: FONT, size: 28, ...(color ? { color } : {}) })] });
  if (CS === 'band' || CS === 'framed') {
    const band = CS === 'band';
    const bd = band ? noB : { style: BorderStyle.SINGLE, size: 18, color: ACCENT };
    children.push(new Table({ width: { size: 9000, type: WidthType.DXA }, columnWidths: [9000],
      rows: [new TableRow({ children: [new TableCell({ width: { size: 9000, type: WidthType.DXA },
        borders: { top: bd, bottom: bd, left: bd, right: bd }, ...(band ? { shading: { fill: ACCENT } } : {}),
        margins: { top: 360, bottom: 360, left: 300, right: 300 },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: title, font: FONT, size: 44, bold: true, color: band ? 'FFFFFF' : ACCENT })] }),
          courseP(band ? 'FFFFFF' : null)] })] })] }));
  } else {
    children.push(new Paragraph({ alignment: al, spacing: { after: 240 },
      ...(LEFT ? { border: { left: { style: BorderStyle.SINGLE, size: 48, color: ACCENT, space: 14 } }, indent: { left: 240 } }
        : { border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: ACCENT, space: 10 } } }),
      children: [new TextRun({ text: title, font: FONT, size: 44, bold: true, color: ACCENT })] }));
    children.push(courseP(null));
  }
  children.push(sp(2000));
  children.push(new Table({
    width: { size: 9000, type: WidthType.DXA }, columnWidths: [2800, 6200],
    rows: [
      fieldRow('Ονοματεπώνυμο:', profile.name),
      fieldRow('Εκπαιδευτής:', profile.instructor),
      fieldRow('Εξάμηνο / Τμήμα:', profile.semester),
      fieldRow('Ημερομηνία:', date)
    ]
  }));
  children.push(new Paragraph({ children: [new PageBreak()] }));

  // Περιεχόμενα
  // Πραγματικός πίνακας περιεχομένων του Word (πεδίο TOC) με υπερσυνδέσμους προς τους τίτλους
  children.push(new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: 'Περιεχόμενα', font: FONT, size: H1, bold: true, color: HC })] }));
  children.push(new TableOfContents('Περιεχόμενα', { hyperlink: true, headingStyleRange: '1-1' }));
  children.push(new Paragraph({ children: [new PageBreak()] }));

  // Ενότητες
  let figNo = 0;
  sections.forEach((s, i) => {
    sIdx = i;
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: i === 0 ? 0 : 360, after: 240 }, keepNext: true,
      border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: HC, space: 4 } },
      children: [new TextRun({ text: `${i + 1}. ${s.heading}`, font: FONT, size: H1, bold: true, color: HC })] }));
    const bl = blocks(s.text);
    const half = Math.ceil(bl.length / 2);
    let imgAt = bl.findIndex((b, k) => k >= half - 1 && b.type === 'p' && (k + 1 >= bl.length || bl[k + 1].type === 'p'));
    if (imgAt < 0) imgAt = bl.length - 1;
    const img = images[i];
    bl.forEach((b, bi) => {
      if (b.type === 'table') {
        const cols = Math.max(...b.rows.map((r) => r.length));
        const w = Math.floor(9000 / cols);
        const bd = { style: BorderStyle.SINGLE, size: 4, color: '999999' };
        children.push(new Table({ width: { size: w * cols, type: WidthType.DXA }, columnWidths: Array(cols).fill(w),
          rows: b.rows.map((r, ri) => new TableRow({ tableHeader: ri === 0, children: Array.from({ length: cols }, (_, ci) =>
            new TableCell({ width: { size: w, type: WidthType.DXA }, borders: { top: bd, bottom: bd, left: bd, right: bd },
              shading: ri === 0 ? { fill: TINT } : (ri % 2 === 0 ? { fill: TINT2 } : undefined), margins: { top: 60, bottom: 60, left: 90, right: 90 },
              children: [new Paragraph({ children: runs(r[ci] || '', ri === 0 ? { bold: true, size: TBL } : { size: TBL }) })] })) })) }));
        children.push(new Paragraph({ spacing: { after: 160 }, children: [] }));
      } else if (b.type === 'sub') {
        children.push(new Paragraph({ spacing: { before: 240, after: 100 }, keepNext: true, outlineLevel: 1,
          children: [new TextRun({ text: b.text, font: FONT, size: H2, bold: true, color: HC })] }));
      } else if (b.type === 'bullet') {
        children.push(new Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 80, line: LINE },
          alignment: AlignmentType.LEFT, children: runs(b.md || b.text) }));
      } else if (b.type === 'num') {
        children.push(new Paragraph({ numbering: { reference: numRef(bi - (b.n - 1)), level: 0 }, spacing: { after: 80, line: LINE },
          alignment: AlignmentType.LEFT, children: runs(b.md || b.text) }));
      } else {
        children.push(new Paragraph({ spacing: { after: AFTER, line: LINE }, alignment: ALIGN, ...(INDENT ? { indent: { firstLine: INDENT } } : {}), children: runs(b.md || b.text) }));
      }
      if (img && bi === imgAt) {
        figNo++;
        const d = fit(img.w, img.h, 420, 300);
        children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 60 }, keepNext: true,
          children: [new ImageRun({ type: img.mime === 'image/png' ? 'png' : 'jpg', data: img.buffer,
            transformation: { width: d.w, height: d.h },
            altText: { title: img.title, description: img.title, name: img.title } })] }));
        children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
          children: [new TextRun({ text: img.kind === 'diagram' ? `Εικόνα ${figNo}: ${img.caption || s.heading}. Σχεδιάγραμμα του συγγραφέα.` : img.kind === 'own' ? `Εικόνα ${figNo}: ${img.caption || s.heading}. Φωτογραφία του συγγραφέα.` : `Εικόνα ${figNo}: ${img.caption || s.heading}. Πηγή: ${img.src || 'Wikimedia Commons'}, ${img.author}, ${img.license}.`,
            font: FONT, size: SMALL, italics: true })] }));
      }
    });
  });

  // Γλωσσάριο
  if (data.glossary && data.glossary.length) {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { after: 240 }, children: [new TextRun({ text: 'Γλωσσάριο όρων', font: FONT, size: H1 - 2, bold: true })] }));
    data.glossary.forEach((g) => children.push(new Paragraph({ spacing: { after: 140, line: Math.max(240, LINE - 40) }, alignment: ALIGN,
      children: [new TextRun({ text: g.term + ': ', font: FONT, size: MID, bold: true }), new TextRun({ text: g.def, font: FONT, size: MID })] })));
  }

  // Βιβλιογραφία
  {
    children.push(new Paragraph({ children: [new PageBreak()] }));
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { after: 240 },
      children: [new TextRun({ text: 'Βιβλιογραφία / Πηγές', font: FONT, size: H1 - 2, bold: true })] }));
    if (!sources.length) children.push(new Paragraph({ spacing: { after: 140 }, children: [new TextRun({ text: '[Δεν χρησιμοποιήθηκαν πηγές με παραπομπές. Πρόσθεσε εδώ τη βιβλιογραφία σου ή τις πηγές από τις οποίες πήρες στοιχεία.]', font: FONT, size: MID, highlight: 'yellow' })] }));
    sources.forEach((s, i) => children.push(new Paragraph({ spacing: { after: 140, line: Math.max(240, LINE - 60) },
      indent: { left: 480, hanging: 480 },
      children: [new TextRun({ text: s.kind === 'scholar' ? `[${i + 1}] ${s.citation}` : `[${i + 1}] ${s.title ? s.title + '. ' : ''}${s.uri} (ημερομηνία πρόσβασης: ${date})`, font: FONT, size: MID })] })));
    if (data.courseFiles && data.courseFiles.length) children.push(new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: 'Σημειώσεις μαθήματος: ' + data.courseFiles.join(', '), font: FONT, size: MID })] }));
  }

  const pages = estimatePages(sections, images, (data.glossary || []).length > 0, FMT);
  const doc = new Document({
    features: { updateFields: true },
    creator: profile.name || 'Σπουδαστής', title,
    styles: { default: { document: { run: { font: FONT, size: SIZE } } },
      paragraphStyles: [{ id: 'TOC1', name: 'toc 1', basedOn: 'Normal', next: 'Normal', run: { size: SIZE, font: FONT }, paragraph: { spacing: { after: 100, line: 320 } } }, { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { size: H1, bold: true, font: FONT, color: HC }, paragraph: { spacing: { before: 240, after: 200 }, outlineLevel: 0 } }] },
    numbering: { config: [{ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }].concat(numRefs.map((r) => ({ reference: r, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] }))) },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: cm(FMT.marginTop), bottom: cm(FMT.marginBottom), left: cm(FMT.marginLeft), right: cm(FMT.marginRight) } } },
      ...(FMT.headerTitle ? { headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT,
        border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB', space: 2 } },
        children: [new TextRun({ text: title, font: FONT, size: 18, color: '666666', italics: true })] })] }) } } : {}),
      ...(FMT.pageNumbers ? { footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: 'Σελίδα ', font: FONT, size: 20 }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20 }), new TextRun({ text: ' από ', font: FONT, size: 20 }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 20 })] })] }) } } : {}),
      children
    }]
  });
  let buf = await Packer.toBuffer(doc);
  buf = await fillTocPages(buf, pages);
  require('fs').writeFileSync(outPath, buf);
  return outPath;
}

// Εκτίμηση σελίδων ώστε ο πίνακας περιεχομένων να έχει αριθμούς ακόμη και πριν ενημερωθεί από το Word
function estimatePages(sections, images, hasGloss, fmt) {
  const WPP = 250 * Math.pow(12 / fmt.size, 2) * (1.5 / fmt.lineSpacing); let pos = 3; const pages = [];
  sections.forEach((s, i) => {
    pages.push(Math.floor(pos)); pos += 0.07;
    blocks(s.text).forEach((b) => { pos += b.type === 'sub' ? 0.05 : b.type === 'table' ? 0.06 * b.rows.length + 0.05 : Math.max(1, (b.text || '').split(/\s+/).length) / WPP + 0.02; });
    if (images[i]) pos += 0.38;
  });
  if (hasGloss) { pos = Math.ceil(pos); pages.push(pos); pos += 1; }
  pages.push(Math.ceil(pos));
  return pages;
}
async function fillTocPages(buf, pages) {
  const z = await JSZip.loadAsync(buf);
  let x = await z.file('word/document.xml').async('string');
  x = x.replace(/(PAGEREF _Toc(\d+) \\h<\/w:instrText><w:fldChar w:fldCharType="separate"\/>)(<w:fldChar w:fldCharType="end"\/>)/g,
    (m, a, n, c) => `${a}<w:t>${pages[+n - 1] || ''}</w:t>${c}`);
  z.file('word/document.xml', x);
  return z.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = { buildDocx };
