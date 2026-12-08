// Dessin d'une signature dans la feuille PDF (E10). Une image illisible (enregistrée avant le
// contrôle complet des PNG, ou abîmée) ne doit pas empêcher l'export de toute la feuille :
// elle est remplacée par une mention, la feuille reste exportable.
export const SIGNATURE_ILLISIBLE = 'signature illisible';

export function drawSignature(
  doc: PDFKit.PDFDocument,
  png: Buffer,
  x: number,
  y: number,
  fit: [number, number],
  color = '#5b6170',
): boolean {
  try {
    doc.image(png, x, y, { fit });
    return true;
  } catch {
    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(color).text(SIGNATURE_ILLISIBLE, x, y + fit[1] / 2 - 4, { width: fit[0], lineBreak: false });
    return false;
  }
}
