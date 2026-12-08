import PDFDocument from 'pdfkit';
import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { fakeSignaturePng, mulberry32 } from '../src/db/seed/signature.ts';
import { drawSignature } from '../src/services/pdf-signature.ts';
import { isValidPng } from '../src/utils/png.ts';
import { signaturePng } from '../src/utils/validation.ts';

function chunk(type: string, data: Buffer) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, crc]);
}

// PNG RVBA comme celui du canvas : chaque ligne = octet de filtre 0 + pixels.
function rgbaPng(width: number, height: number, rows?: Buffer) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const pixels = rows ?? Buffer.alloc((1 + width * 4) * height);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const dataUrl = (png: Buffer) => `data:image/png;base64,${png.toString('base64')}`;

// Image de la première recette : en-tête PNG correct, données d'image trop courtes.
const RECETTE_CORROMPU = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
    '1f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082',
  'hex',
);

describe('isValidPng (E10)', () => {
  it('accepte un PNG RVBA bien formé', () => {
    expect(isValidPng(rgbaPng(240, 80))).toBe(true);
  });

  it('accepte les signatures factices du jeu de démonstration', () => {
    const random = mulberry32(111);
    for (let i = 0; i < 5; i++) expect(isValidPng(fakeSignaturePng(random))).toBe(true);
  });

  it("refuse l'image corrompue de la recette", () => {
    expect(isValidPng(RECETTE_CORROMPU)).toBe(false);
  });

  it('refuse un PNG tronqué', () => {
    const png = rgbaPng(240, 80);
    expect(isValidPng(png.subarray(0, png.length - 20))).toBe(false);
  });

  it('refuse un bloc dont le CRC est faux', () => {
    const png = Buffer.from(rgbaPng(240, 80));
    png[40] = png[40]! ^ 0xff;
    expect(isValidPng(png)).toBe(false);
  });

  it("refuse des données d'image de mauvaise taille", () => {
    expect(isValidPng(rgbaPng(240, 80, Buffer.alloc(100)))).toBe(false);
  });

  it('refuse un filtre de ligne inconnu', () => {
    const rows = Buffer.alloc((1 + 4 * 4) * 4);
    rows[0] = 9;
    expect(isValidPng(rgbaPng(4, 4, rows))).toBe(false);
  });

  it('refuse des dimensions démesurées', () => {
    expect(isValidPng(rgbaPng(5000, 1))).toBe(false);
  });
});

describe('signaturePng (validation de la requête)', () => {
  it('accepte une signature valide', () => {
    expect(signaturePng.safeParse(dataUrl(rgbaPng(240, 80))).success).toBe(true);
  });

  it('refuse une signature corrompue', () => {
    expect(signaturePng.safeParse(dataUrl(RECETTE_CORROMPU)).success).toBe(false);
  });
});

describe('drawSignature (export PDF)', () => {
  it('dessine une signature valide', () => {
    const doc = new PDFDocument();
    expect(drawSignature(doc, rgbaPng(240, 80), 10, 10, [110, 20])).toBe(true);
    doc.end();
  });

  it("n'interrompt pas l'export sur une image illisible", async () => {
    const doc = new PDFDocument();
    const parts: Buffer[] = [];
    doc.on('data', (b: Buffer) => parts.push(b));
    const done = new Promise((resolve) => doc.on('end', resolve));
    expect(drawSignature(doc, RECETTE_CORROMPU, 10, 10, [110, 20])).toBe(false);
    doc.end();
    await done;
    expect(Buffer.concat(parts).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
