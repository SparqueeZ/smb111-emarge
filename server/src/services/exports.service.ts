import PDFDocument from 'pdfkit';
import { config } from '../config.ts';
import { pool } from '../db/pool.ts';
import { conflict, forbidden } from '../errors.ts';
import type { AuthUser } from '../types/auth.ts';
import { formatDate, formatLongDate, formatTime, STATUT_LABEL } from '../utils/format.ts';
import { sheetFingerprint } from './fingerprint.ts';
import { drawSignature } from './pdf-signature.ts';
import { findSeance, type StatutEmargement } from './seances.service.ts';

interface SheetLine {
  nom: string;
  prenom: string;
  statut: StatutEmargement;
  horodatage: Date | null;
  empreinte: string | null;
  signature: Buffer | null;
}

// Contenu d'une feuille clôturée (RG11) et son empreinte de contrôle (brief 12.13).
async function loadSheet(user: AuthUser, seanceId: string) {
  const seance = await findSeance(pool, seanceId);
  if (!user.roles.includes('gestionnaire') && seance.formateur_id !== user.id) {
    throw forbidden('Cette séance ne vous concerne pas');
  }
  // UC-07 : une séance non clôturée ne s'exporte pas.
  if (seance.statut !== 'cloturee') throw conflict('seance_non_cloturee', "La feuille n'est disponible qu'après clôture");

  const { rows } = await pool.query<SheetLine & { role: string }>(
    `SELECT e.role, e.statut, e.horodatage, e.empreinte, e.signature, u.nom, u.prenom
     FROM emargement e JOIN utilisateur u ON u.id = e.utilisateur_id
     WHERE e.seance_id = $1
     ORDER BY u.nom, u.prenom`,
    [seanceId],
  );
  const lignes = rows.filter((r) => r.role === 'apprenant');
  const formateur = rows.find((r) => r.role === 'formateur') ?? null;
  const corrections = await pool.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM correction c JOIN emargement e ON e.id = c.emargement_id WHERE e.seance_id = $1`,
    [seanceId],
  );

  // Contenu canonique : ce qui figure sur la feuille, sans les octets propres au PDF.
  const content = {
    seance: seance.id,
    formation: { code: seance.formation_code, intitule: seance.formation_intitule },
    module: { code: seance.module_code, intitule: seance.module_intitule },
    groupe: { libelle: seance.groupe_libelle, annee: seance.groupe_annee },
    date: seance.date,
    debut: seance.debut.slice(0, 5),
    fin: seance.fin.slice(0, 5),
    salle: seance.salle,
    formateur: { prenom: seance.formateur_prenom, nom: seance.formateur_nom, empreinte: formateur?.empreinte ?? null },
    closeLe: seance.close_le,
    apprenants: lignes.map((l) => ({
      nom: l.nom,
      prenom: l.prenom,
      statut: l.statut,
      horodatage: l.horodatage,
      empreinte: l.empreinte,
    })),
  };
  return { seance, lignes, formateur, corrections: corrections.rows[0]?.n ?? 0, empreinte: sheetFingerprint(content) };
}

const INK = '#16181d';
const MUTED = '#5b6170';
const RULE = '#d5d8de';

// US13 : feuille d'émargement PDF, mise en page de la maquette D02.
export async function feuillePdf(user: AuthUser, seanceId: string, exportedBy: string): Promise<{ pdf: Buffer; filename: string }> {
  const { seance, lignes, formateur, corrections, empreinte } = await loadSheet(user, seanceId);
  const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true, info: { Title: "Feuille d'émargement" } });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((resolve) => doc.on('end', resolve));

  const left = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  const width = right - left;

  // En-tête
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text((process.env.CENTRE_NOM ?? 'Centre de formation').toUpperCase(), left, 48);
  doc.font('Helvetica-Bold').fontSize(24).fillColor(INK).text("Feuille d'émargement", left, 62);
  doc.roundedRect(right - 92, 50, 20, 20, 5).fill('#ffd23f');
  doc
    .moveTo(right - 88, 61)
    .bezierCurveTo(right - 86, 55, right - 84, 66, right - 81.5, 60)
    .bezierCurveTo(right - 79, 54, right - 77, 66, right - 76, 58)
    .lineWidth(1.8)
    .lineCap('round')
    .stroke(INK);
  doc.font('Helvetica-Bold').fontSize(14).fillColor(INK).text('Émarge', right - 66, 53);
  doc.moveTo(left, 100).lineTo(right, 100).lineWidth(1.2).stroke(INK);

  // Informations de la séance (RG11)
  const col = width / 3;
  const info: [string, string][] = [
    ['Formation', `${seance.formation_code}, ${seance.formation_intitule}`],
    ['Module', `${seance.module_code}, ${seance.module_intitule}`],
    ['Groupe', `${seance.groupe_libelle}, promotion ${seance.groupe_annee}`],
    ['Date', formatLongDate(seance.date)],
    ['Horaires et salle', `${seance.debut.slice(0, 5)} à ${seance.fin.slice(0, 5)}, ${seance.salle}`],
    ['Animée par', `${seance.formateur_prenom} ${seance.formateur_nom}`],
  ];
  info.forEach(([label, value], i) => {
    const x = left + (i % 3) * col;
    const y = 112 + Math.floor(i / 3) * 40;
    doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(label, x, y, { width: col - 10 });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(value, x, y + 12, { width: col - 10, lineBreak: false, ellipsis: true });
  });
  doc.moveTo(left, 196).lineTo(right, 196).lineWidth(0.8).stroke(INK);

  // Tableau des apprenants
  const cols = { n: left, nom: left + 32, statut: left + 230, heure: left + 330, sig: left + 390 };
  const rowH = 26;
  const header = (y: number) => {
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MUTED);
    doc.text('N°', cols.n, y, { width: 24, align: 'right' });
    doc.text('Apprenant', cols.nom, y);
    doc.text('Statut', cols.statut, y);
    doc.text('Heure', cols.heure, y, { width: 40, align: 'right' });
    doc.text('Signature', cols.sig, y);
    doc.moveTo(left, y + 16).lineTo(right, y + 16).lineWidth(0.5).stroke(RULE);
    return y + 22;
  };
  let y = header(208);
  const bottomLimit = doc.page.height - 200;
  lignes.forEach((l, i) => {
    if (y + rowH > bottomLimit) {
      doc.addPage();
      y = header(60);
    }
    const textY = y + 8;
    doc.font('Helvetica').fontSize(10).fillColor(INK).text(String(i + 1), cols.n, textY, { width: 24, align: 'right' });
    doc.font('Helvetica-Bold').text(l.nom.toUpperCase(), cols.nom, textY, { continued: true });
    doc.font('Helvetica').text(` ${l.prenom}`);
    doc.font('Helvetica-Bold').text(STATUT_LABEL[l.statut], cols.statut, textY);
    if (l.horodatage) doc.text(formatTime(l.horodatage), cols.heure, textY, { width: 40, align: 'right' });
    if (l.signature) drawSignature(doc, l.signature, cols.sig, y + 3, [110, rowH - 6], MUTED);
    doc.moveTo(left, y + rowH).lineTo(right, y + rowH).lineWidth(0.5).stroke(RULE);
    y += rowH;
  });
  doc.moveTo(left, y).lineTo(right, y).lineWidth(1.2).stroke(INK);

  const count = (s: StatutEmargement) => lignes.filter((l) => l.statut === s).length;
  const parts = [
    `${count('present')} présent(s)`,
    `${count('en_retard')} en retard (signature plus de ${config.rules.lateAfterMinutes} min après le début)`,
    `${count('absent')} absent(s)`,
    ...(count('excuse') ? [`${count('excuse')} excusé(s)`] : []),
  ];
  doc.font('Helvetica').fontSize(9.5).fillColor(MUTED).text(`${lignes.length} inscrits : ${parts.join(', ')}.`, left, y + 10, { width });

  // Pied : empreinte de contrôle et signature du formateur
  const footY = doc.page.height - 190;
  doc.moveTo(left, footY).lineTo(right, footY).lineWidth(0.8).stroke(INK);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Empreinte de contrôle (SHA-256 du contenu de la feuille)', left, footY + 26);
  doc.font('Courier').fontSize(10.5).fillColor(INK).text(`${empreinte.slice(0, 32)}\n${empreinte.slice(32)}`, left, footY + 42);
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor(MUTED)
    .text(
      `Toute modification du contenu de cette feuille produirait une empreinte différente. ${
        corrections ? `${corrections} correction(s) motivée(s) enregistrée(s) à la date d'export.` : "Aucune correction enregistrée à la date d'export."
      }`,
      left,
      footY + 74,
      { width: width / 2 },
    );

  const sigX = left + width * 0.58;
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text('Signature de clôture', sigX, footY + 14);
  if (formateur?.signature) drawSignature(doc, formateur.signature, sigX, footY + 30, [width * 0.4, 50], MUTED);
  doc.moveTo(sigX, footY + 88).lineTo(right, footY + 88).lineWidth(0.8).stroke(INK);
  if (seance.close_le) {
    doc
      .fontSize(8.5)
      .text(
        `Clôturée par ${seance.formateur_prenom} ${seance.formateur_nom} le ${formatDate(seance.close_le)} à ${formatTime(seance.close_le)}`,
        sigX,
        footY + 94,
        { width: right - sigX },
      );
  }

  // Bas de page sur chaque page
  const now = new Date();
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(i);
    // Écriture sous la marge basse : sans cela, pdfkit ouvrirait une nouvelle page.
    doc.page.margins.bottom = 0;
    const by = doc.page.height - 40;
    doc.font('Helvetica').fontSize(8).fillColor(MUTED);
    doc.text(`Exportée par ${exportedBy} le ${formatDate(now)} à ${formatTime(now)}`, left, by, { lineBreak: false });
    doc.text(`Page ${i + 1} sur ${range.count}`, left, by, { width, align: 'right', lineBreak: false });
  }

  doc.end();
  await done;
  const filename = `emargement_${seance.date}_${seance.module_code}_${seance.groupe_libelle}`.replace(/[^\w-]+/g, '-');
  return { pdf: Buffer.concat(chunks), filename: `${filename}.pdf` };
}

export interface CsvFilters {
  formationId?: string;
  groupeId?: string;
  du: string;
  au: string;
}

// US14 (facultatif) : export tableur de l'assiduité. Séparateur « ; » et BOM pour Excel en français.
export async function assiduiteCsv(filters: CsvFilters): Promise<string> {
  const params: unknown[] = [filters.du, filters.au];
  const where = [`s.date BETWEEN $1 AND $2`, `s.statut IN ('ouverte', 'cloturee')`, `e.role = 'apprenant'`];
  if (filters.formationId) {
    params.push(filters.formationId);
    where.push(`g.formation_id = $${params.length}`);
  }
  if (filters.groupeId) {
    params.push(filters.groupeId);
    where.push(`s.groupe_id = $${params.length}`);
  }
  const { rows } = await pool.query(
    `SELECT s.date, s.debut, s.fin, f.code AS formation, m.code AS module, m.intitule AS module_intitule,
            g.libelle AS groupe, fo.prenom || ' ' || fo.nom AS formateur, s.salle,
            u.nom, u.prenom, u.identifiant, e.statut, e.horodatage
     FROM emargement e
     JOIN seance s ON s.id = e.seance_id
     JOIN groupe g ON g.id = s.groupe_id
     JOIN formation f ON f.id = g.formation_id
     JOIN module m ON m.id = s.module_id
     JOIN utilisateur u ON u.id = e.utilisateur_id
     JOIN utilisateur fo ON fo.id = s.formateur_id
     WHERE ${where.join(' AND ')}
     ORDER BY s.date, s.debut, g.libelle, u.nom, u.prenom`,
    params,
  );
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['date', 'debut', 'fin', 'formation', 'module', 'intitule', 'groupe', 'formateur', 'salle', 'nom', 'prenom', 'identifiant', 'statut', 'heure'];
  const lines = rows.map((r) =>
    [
      r.date,
      r.debut.slice(0, 5),
      r.fin.slice(0, 5),
      r.formation,
      r.module,
      r.module_intitule,
      r.groupe,
      r.formateur,
      r.salle,
      r.nom,
      r.prenom,
      r.identifiant,
      STATUT_LABEL[r.statut as StatutEmargement],
      r.horodatage ? formatTime(r.horodatage) : '',
    ]
      .map(esc)
      .join(';'),
  );
  return `﻿${[header.join(';'), ...lines].join('\r\n')}\r\n`;
}
