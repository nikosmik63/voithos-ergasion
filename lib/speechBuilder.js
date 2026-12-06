const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Footer, PageNumber } = require('docx');
const FONT = 'Arial';
const para = (text, o = {}) => new Paragraph({ spacing: { after: 160, line: 340 }, children: [new TextRun({ text, font: FONT, size: 26, ...o })] });
const head = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 120 }, children: [new TextRun({ text, font: FONT, size: 28, bold: true, color: '1F3A5F' })] });

async function buildSpeech(data, outPath) {
  const { title, profile, slides, speech } = data;
  const mm = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const kids = [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: 'Σημειώσεις παρουσίασης', font: FONT, size: 40, bold: true, color: '1F3A5F' })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: title, font: FONT, size: 28 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new TextRun({ text: profile.name || '', font: FONT, size: 24 })] }),
    para(`Εκτιμώμενη διάρκεια ομιλίας: περίπου ${mm(speech.seconds)} λεπτά (στόχος ${speech.minutes} λεπτά). Η εκτίμηση βασίζεται σε ρυθμό ομιλίας περίπου 120 λέξεις το λεπτό· κάνε μία πρόβα φωναχτά και προσάρμοσέ την.`, { italics: true, size: 22 }),
    head('Έναρξη (διαφάνεια τίτλου)'), para(speech.opening)
  ];
  slides.forEach((s, i) => {
    const t = speech.scripts[i] || '';
    kids.push(head(`Διαφάνεια ${i + 2}: ${s.title}`));
    kids.push(para(t));
    if (s.takeaway) kids.push(para('Να θυμάσαι: ' + s.takeaway, { bold: true, size: 22, color: '2E86AB' }));
    kids.push(para(`≈ ${Math.max(1, Math.round(t.split(/\s+/).filter(Boolean).length / 2))} δευτερόλεπτα`, { size: 18, color: '888888' }));
  });
  kids.push(head('Κλείσιμο')); kids.push(para(speech.closing));
  if (speech.questions.length) {
    kids.push(head('Ερωτήσεις που μπορεί να σου κάνουν'));
    speech.questions.forEach((x, i) => { kids.push(para(`${i + 1}. ${x.q}`, { bold: true })); kids.push(para('Πρόταση απάντησης: ' + x.a)); });
    kids.push(para('Οι απαντήσεις είναι προτάσεις βασισμένες στο κείμενο· πες τες με δικά σου λόγια και με παράδειγμα από τη δική σου εμπειρία.', { italics: true, size: 22 }));
  }
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 26 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 20 })] })] }) },
      children: kids }]
  });
  require('fs').writeFileSync(outPath, await Packer.toBuffer(doc));
  return outPath;
}
module.exports = { buildSpeech };
