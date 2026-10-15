import { crc32, deflateSync } from 'node:zlib';

// Génère un faux tracé de signature (PNG transparent) pour les données de démonstration.
// Encodeur PNG minimal : aucune dépendance graphique native dans l'image.

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export function fakeSignaturePng(random: () => number, width = 240, height = 80): Buffer {
  const alpha = new Float32Array(width * height);
  const plot = (x: number, y: number) => {
    const r = 1.6;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const px = Math.round(x + dx);
        const py = Math.round(y + dy);
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        const d = Math.hypot(px - x, py - y);
        const a = Math.max(0, Math.min(1, r - d + 0.5));
        const i = py * width + px;
        alpha[i] = Math.max(alpha[i]!, a);
      }
    }
  };

  // Boucles d'écriture : somme de sinusoïdes, amplitude décroissante vers la fin du trait.
  const loops = 3 + Math.floor(random() * 4);
  const amp = 14 + random() * 14;
  const phase = random() * Math.PI;
  const tail = 0.55 + random() * 0.3;
  for (let t = 0; t <= 1; t += 0.0008) {
    const x = 12 + t * (width - 24);
    const envelope = t < tail ? 1 : Math.max(0.15, 1 - (t - tail) / (1 - tail));
    const y =
      height / 2 +
      Math.sin(t * loops * 2 * Math.PI + phase) * amp * envelope +
      Math.sin(t * 23 + phase) * 3 -
      (t < 0.12 ? (0.12 - t) * 120 : 0);
    plot(x, y);
  }

  // Encre #16181d, fond transparent ; un octet de filtre (0) par ligne.
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 4 + 1);
    for (let x = 0; x < width; x++) {
      const o = row + 1 + x * 4;
      raw[o] = 0x16;
      raw[o + 1] = 0x18;
      raw[o + 2] = 0x1d;
      raw[o + 3] = Math.round(alpha[y * width + x]! * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // profondeur
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
