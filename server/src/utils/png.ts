import { crc32, inflateSync } from 'node:zlib';

// Contrôle complet d'un PNG de signature (E10) : en-tête, découpage en blocs, CRC de chaque
// bloc, IHDR cohérent, données d'image décompressibles et de la bonne taille. Une image qui
// passe ce contrôle est lisible par pdfkit : une signature corrompue ne peut plus entrer en
// base puis bloquer l'export de toute la feuille.

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Le canvas de signature fait quelques centaines de pixels de côté.
export const MAX_SIGNATURE_SIDE = 4000;

// Profondeurs autorisées par type de couleur (PNG, §11.2.2) et nombre de canaux.
const COLOR_TYPES: Record<number, { depths: number[]; channels: number }> = {
  0: { depths: [1, 2, 4, 8, 16], channels: 1 }, // niveaux de gris
  2: { depths: [8, 16], channels: 3 }, // RVB
  3: { depths: [1, 2, 4, 8], channels: 1 }, // palette
  4: { depths: [8, 16], channels: 2 }, // gris + alpha
  6: { depths: [8, 16], channels: 4 }, // RVBA (canvas)
};

export function isValidPng(png: Buffer): boolean {
  if (png.length < 8 + 25 + 12 || !png.subarray(0, 8).equals(PNG_MAGIC)) return false;

  let offset = 8;
  let ihdr: { width: number; height: number; depth: number; colorType: number } | null = null;
  let hasPalette = false;
  let ended = false;
  const idat: Buffer[] = [];

  while (offset < png.length) {
    if (offset + 12 > png.length) return false;
    const length = png.readUInt32BE(offset);
    const type = png.toString('latin1', offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (length > 0x7fffffff || end > png.length) return false;
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (crc32(png.subarray(offset + 4, offset + 8 + length)) !== png.readUInt32BE(offset + 8 + length)) return false;

    if (!ihdr && type !== 'IHDR') return false;
    if (type === 'IHDR') {
      if (ihdr || length !== 13) return false;
      ihdr = { width: data.readUInt32BE(0), height: data.readUInt32BE(4), depth: data[8]!, colorType: data[9]! };
      const ct = COLOR_TYPES[ihdr.colorType];
      // Compression 0, filtre 0, entrelacement 0 : c'est ce que produit le canvas.
      if (!ct || !ct.depths.includes(ihdr.depth) || data[10] !== 0 || data[11] !== 0 || data[12] !== 0) return false;
      if (ihdr.width < 1 || ihdr.height < 1 || ihdr.width > MAX_SIGNATURE_SIDE || ihdr.height > MAX_SIGNATURE_SIDE) return false;
    } else if (type === 'PLTE') {
      hasPalette = true;
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      ended = end === png.length;
      break;
    }
    offset = end;
  }
  if (!ihdr || !ended || idat.length === 0 || (ihdr.colorType === 3 && !hasPalette)) return false;

  // Chaque ligne : un octet de filtre (0 à 4) puis les pixels.
  const rowBytes = 1 + Math.ceil((ihdr.width * COLOR_TYPES[ihdr.colorType]!.channels * ihdr.depth) / 8);
  const expected = rowBytes * ihdr.height;
  let pixels: Buffer;
  try {
    pixels = inflateSync(Buffer.concat(idat), { maxOutputLength: expected + 1 });
  } catch {
    return false;
  }
  if (pixels.length !== expected) return false;
  for (let row = 0; row < ihdr.height; row++) {
    if (pixels[row * rowBytes]! > 4) return false;
  }
  return true;
}
