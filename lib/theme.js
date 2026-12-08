// Χρώματα και στυλ εξωφύλλου του Word (δεν αφορούν το χρώμα των γραμμάτων του κειμένου, μόνο τίτλους, γραμμές και πίνακες)
const PALETTES = {
  navy: { name: 'Μπλε ναυτικό', accent: '1F3A5F', tint: 'D6E4F0', tint2: 'F4F7FA' },
  teal: { name: 'Τιρκουάζ', accent: '0F6B73', tint: 'D5ECEE', tint2: 'F1F8F9' },
  forest: { name: 'Πράσινο δάσους', accent: '2F5D46', tint: 'D9EBE0', tint2: 'F2F8F4' },
  burgundy: { name: 'Μπορντό', accent: '7A1F3D', tint: 'F0DCE3', tint2: 'FAF3F5' },
  terracotta: { name: 'Τερακότα', accent: 'B4553A', tint: 'F3DFD6', tint2: 'FBF5F2' },
  violet: { name: 'Βιολετί', accent: '5B3F8C', tint: 'E4DCF0', tint2: 'F6F3FA' },
  graphite: { name: 'Γραφίτης', accent: '333F48', tint: 'DDE1E4', tint2: 'F4F5F6' },
  black: { name: 'Ασπρόμαυρο', accent: '000000', tint: 'E5E5E5', tint2: 'F6F6F6' }
};
const COVERS = {
  classic: { name: 'Κλασικό', desc: 'Κεντραρισμένο, με λεπτή γραμμή κάτω από τον τίτλο' },
  modern: { name: 'Μοντέρνο', desc: 'Αριστερά, με χοντρή έγχρωμη γραμμή στο πλάι' },
  band: { name: 'Έγχρωμη ζώνη', desc: 'Ο τίτλος μέσα σε έγχρωμο πλαίσιο με λευκά γράμματα' },
  framed: { name: 'Με πλαίσιο', desc: 'Ο τίτλος μέσα σε πλαίσιο με έγχρωμο περίγραμμα' }
};
const theme = (key) => PALETTES[key] || PALETTES.navy;
module.exports = { PALETTES, COVERS, theme };
