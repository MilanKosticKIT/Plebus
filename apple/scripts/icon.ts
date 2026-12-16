// Rasterises apple/art/icon.svg (the favicon motif: a green square and one light triangle) into
// the 1024 × 1024 app icon PNG with plain pixel math, so no image library is needed.
// Run: node apple/scripts/icon.ts
// ART-FALLBACK: replace with a painted icon later (art/areas/apple-app.md).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const SIZE = 1024;
const UNIT = SIZE / 16; // the SVG's viewBox is 16 × 16
const BG = [0x38, 0xa1, 0x69];
const FG = [0xf5, 0xe6, 0xc8];
/** The roof triangle of the favicon: M3 12 8 4l5 8z. */
const TRIANGLE: [number, number][] = [
  [3, 12],
  [8, 4],
  [13, 12],
].map(([x, y]) => [x * UNIT, y * UNIT]);

function inside(px: number, py: number): boolean {
  let sign = 0;
  for (let i = 0; i < 3; i++) {
    const [ax, ay] = TRIANGLE[i]!;
    const [bx, by] = TRIANGLE[(i + 1) % 3]!;
    const cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
    if (cross !== 0) {
      if (sign === 0) sign = Math.sign(cross);
      else if (Math.sign(cross) !== sign) return false;
    }
  }
  return true;
}

/** RGB pixels, 4 × 4 samples per pixel for smooth edges. */
export function iconPixels(): Buffer {
  const out = Buffer.alloc(SIZE * SIZE * 3);
  const S = 4;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let hits = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) if (inside(x + (sx + 0.5) / S, y + (sy + 0.5) / S)) hits++;
      const t = hits / (S * S);
      for (let c = 0; c < 3; c++) out[(y * SIZE + x) * 3 + c] = Math.round(BG[c]! * (1 - t) + FG[c]! * t);
    }
  }
  return out;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** An 8-bit RGB PNG without alpha (the App Store refuses icons with transparency). */
export function png(width: number, height: number, rgb: Buffer): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // colour type RGB
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // filter: none
    rgb.copy(raw, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = fileURLToPath(new URL('../Plebus/Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png', import.meta.url));
  writeFileSync(file, png(SIZE, SIZE, iconPixels()));
  console.log(`wrote ${file}`);
}
