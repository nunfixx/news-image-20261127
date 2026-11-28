// News image — Friday 27 November 2026. One 1024x1024 newspaper front page,
// drawn pixel by pixel with the Node standard library only (node:fs, node:path,
// node:zlib). No external dependencies, no font files, no network, no random
// values: the same input always produces the same PNG bytes.
//
// Seven verified stories of Friday 27 November 2026 (see NOTES-27NOV-VERIFY.md):
// Kuwait drone attack, Trump to Putin, UK veterans, EU summit collapse,
// Bogor mine flood, Gaza, Kim freezes aid to Russia.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// PNG encoding (hand-written: signature, IHDR, IDAT, IEND, CRC32)
// ---------------------------------------------------------------------------

const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePng(rgba: Buffer, width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0; // filter: none
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Canvas: a flat RGBA buffer with simple shape primitives
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

const pixels = Buffer.alloc(W * H * 4);

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 4;
  pixels[i] = c[0];
  pixels[i + 1] = c[1];
  pixels[i + 2] = c[2];
  pixels[i + 3] = 255;
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(W, x + w);
  const y1 = Math.min(H, y + h);
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 4;
      pixels[i] = c[0];
      pixels[i + 1] = c[1];
      pixels[i + 2] = c[2];
      pixels[i + 3] = 255;
    }
  }
}

function hLine(x0: number, x1: number, y: number, c: RGB): void {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) setPixel(x, y, c);
}

function line(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    setPixel(x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let dy = -r; dy <= r; dy++) {
    const dx = Math.floor(Math.sqrt(r * r - dy * dy));
    hLine(cx - dx, cx + dx, cy + dy, c);
  }
}

function ring(cx: number, cy: number, r: number, c: RGB): void {
  for (let a = 0; a < 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    setPixel(Math.round(cx + r * Math.cos(rad)), Math.round(cy + r * Math.sin(rad)), c);
  }
}

function fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: [number, number, number, number][] = [
      [x0, y0, x1, y1],
      [x1, y1, x2, y2],
      [x2, y2, x0, y0],
    ];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(Math.round(ax + ((y - ay) * (bx - ax)) / (by - ay)));
      }
    }
    if (xs.length >= 2) hLine(Math.min(...xs), Math.max(...xs), y, c);
  }
}

// ---------------------------------------------------------------------------
// Bitmap font: 5 wide x 7 tall, drawn from glyph rows written for this file
// ---------------------------------------------------------------------------

const FONT: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  "'": ['..#..', '..#..', '..#..', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.#.#.', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '.###.', '.....', '.....', '.....'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.#...'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '#.##.', '#..##'],
  '+': ['.....', '..#..', '..#..', '.###.', '..#..', '..#..', '.....'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '€': ['.###.', '#...#', '#....', '####.', '#....', '#...#', '.###.'],
  '=': ['.....', '.....', '.###.', '.....', '.###.', '.....', '.....'],
  '*': ['.....', '.#.#.', '..#..', '.###.', '..#..', '.#.#.', '.....'],
};

function textWidth(text: string, scale: number): number {
  if (text.length === 0) return 0;
  return text.length * 6 * scale - scale;
}

function drawText(x: number, y: number, text: string, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of text) {
    const glyph = FONT[ch] ?? FONT['?'];
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row][col] === '#') {
          fillRect(cx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawTextCentred(cx: number, y: number, text: string, scale: number, c: RGB): void {
  drawText(cx - Math.floor(textWidth(text, scale) / 2), y, text, scale, c);
}

// Wrap a string into lines that fit maxWidth at the given scale.
function wrap(text: string, maxWidth: number, scale: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur === '' ? w : cur + ' ' + w;
    if (textWidth(test, scale) <= maxWidth) {
      cur = test;
    } else {
      if (cur !== '') lines.push(cur);
      cur = w;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

// ---------------------------------------------------------------------------
// Colours and panel layout
// ---------------------------------------------------------------------------

const CREAM: RGB = [247, 243, 232];
const PAPER: RGB = [253, 251, 243];
const INK: RGB = [24, 28, 36];
const NAVY: RGB = [20, 36, 61];
const SLATE: RGB = [31, 50, 71];
const SLATE2: RGB = [43, 66, 92];
const GOLD: RGB = [217, 164, 65];
const WHITE: RGB = [245, 245, 240];
const MUTED: RGB = [112, 118, 128];
const RED: RGB = [178, 52, 44];
const BLUE: RGB = [46, 92, 150];
const GREEN: RGB = [46, 125, 74];
const PURPLE: RGB = [110, 74, 158];
const BROWN: RGB = [146, 96, 44];
const DARK: RGB = [28, 30, 38];

const MARGIN = 16;
const GRID_GAP = 12;
const COL_W = 322;
const ROW_H = 264;

// Draw one grid panel. Returns nothing; visual is drawn in the bottom strip.
function panel(
  x: number,
  y: number,
  accent: RGB,
  kicker: string,
  headLines: string[],
  bigText: string,
  bigScale: number,
  bigColor: RGB,
  factLines: string[],
  visual: (vx: number, vy: number, vw: number, vh: number) => void,
): void {
  fillRect(x, y, COL_W, ROW_H, PAPER);
  fillRect(x, y, COL_W, 8, accent);
  // thin frame
  fillRect(x, y + ROW_H - 1, COL_W, 1, MUTED);
  fillRect(x, y, 1, ROW_H, MUTED);
  fillRect(x + COL_W - 1, y, 1, ROW_H, MUTED);
  const pad = 12;
  const inner = COL_W - pad * 2;
  let cy = y + 18;
  drawText(x + pad, cy, kicker, 2, accent);
  cy += 22;
  for (const ln of headLines) {
    drawText(x + pad, cy, ln, 3, INK);
    cy += 22;
  }
  cy += 2;
  drawText(x + pad, cy, bigText, bigScale, bigColor);
  cy += 7 * bigScale + 8;
  for (const ln of factLines) {
    const wrapped = wrap(ln, inner, 2);
    for (const wl of wrapped) {
      drawText(x + pad, cy, wl, 2, INK);
      cy += 15;
    }
  }
  const stripY = y + ROW_H - 58;
  const stripH = 58;
  visual(x, stripY, COL_W, stripH);
  fillRect(x, stripY, COL_W, 1, MUTED);
}

// ---------------------------------------------------------------------------
// Visual motifs (simple shapes, one per panel)
// ---------------------------------------------------------------------------

// Lead: dusk sky over a Gulf radar station, drone silhouette, radar arcs.
function visualLead(vx: number, vy: number, vw: number, vh: number): void {
  // sky bands, dusk gradient
  const bands: RGB[] = [
    [24, 34, 58],
    [38, 52, 84],
    [62, 74, 104],
    [112, 84, 74],
    [188, 122, 62],
  ];
  for (let i = 0; i < bands.length; i++) {
    fillRect(vx, vy + Math.floor((i * vh) / bands.length), vw, Math.ceil(vh / bands.length) + 1, bands[i]);
  }
  // ground
  fillRect(vx, vy + vh - 26, vw, 26, [18, 22, 30]);
  // radar dome + mast
  const dx = vx + 78;
  const gy = vy + vh - 26;
  fillRect(dx - 3, gy - 66, 6, 66, [200, 200, 190]);
  fillCircle(dx, gy - 72, 16, [220, 220, 205]);
  fillRect(dx - 16, gy - 72, 32, 4, [220, 220, 205]);
  // radar arcs
  ring(dx, gy - 72, 30, GOLD);
  ring(dx, gy - 72, 44, GOLD);
  // drone silhouette, upper right
  const qx = vx + vw - 92;
  const qy = vy + 52;
  fillRect(qx - 26, qy - 4, 52, 8, INK);
  fillRect(qx - 6, qy - 3, 12, 10, INK);
  fillRect(qx - 34, qy - 8, 16, 3, INK);
  fillRect(qx + 18, qy - 8, 16, 3, INK);
  fillRect(qx - 2, qy + 7, 4, 12, INK);
  // small stars
  const stars: [number, number][] = [
    [vx + 180, vy + 18],
    [vx + 220, vy + 34],
    [vx + 150, vy + 48],
    [vx + vw - 40, vy + 20],
  ];
  for (const [sx, sy] of stars) {
    fillRect(sx, sy, 3, 3, [240, 230, 190]);
  }
}

// Trump / Putin: two facing silhouettes over a map band.
function visualTrump(vx: number, vy: number, vw: number, vh: number): void {
  fillRect(vx, vy, vw, vh, [26, 38, 58]);
  // map band
  fillRect(vx, vy + vh - 18, vw, 18, [52, 74, 104]);
  line(vx + 10, vy + vh - 18, vx + 60, vy + 12, [120, 140, 170]);
  line(vx + 60, vy + 12, vx + 120, vy + vh - 18, [120, 140, 170]);
  // left silhouette (blue)
  fillCircle(vx + 78, vy + 22, 13, BLUE);
  fillRect(vx + 62, vy + 36, 32, 22, BLUE);
  // right silhouette (red)
  fillCircle(vx + vw - 78, vy + 22, 13, RED);
  fillRect(vx + vw - 94, vy + 36, 32, 22, RED);
  // speech burst between them
  fillRect(vx + vw / 2 - 14, vy + 16, 28, 12, GOLD);
  fillTriangle(vx + vw / 2 - 6, vy + 28, vx + vw / 2 + 6, vy + 28, vx + vw / 2, vy + 38, GOLD);
  drawText(vx + vw / 2 - 9, vy + 18, '!', 1, INK);
}

// UK veterans: airmail envelope.
function visualEnvelope(vx: number, vy: number, vw: number, vh: number): void {
  fillRect(vx, vy, vw, vh, [232, 226, 208]);
  const ex = vx + 96;
  const ey = vy + 8;
  const ew = 130;
  const eh = 42;
  fillRect(ex, ey, ew, eh, WHITE);
  // airmail border
  for (let i = 0; i < 10; i++) {
    fillRect(ex + 2 + i * 13, ey + 2, 7, 3, i % 2 === 0 ? RED : BLUE);
    fillRect(ex + 2 + i * 13, ey + eh - 5, 7, 3, i % 2 === 0 ? BLUE : RED);
  }
  // flap
  line(ex, ey, ex + ew / 2, ey + 22, MUTED);
  line(ex + ew, ey, ex + ew / 2, ey + 22, MUTED);
  // stamp
  fillRect(ex + ew - 22, ey + 5, 16, 14, RED);
  fillCircle(ex + ew - 14, ey + 12, 4, WHITE);
}

// EU summit: empty chairs around a table.
function visualChairs(vx: number, vy: number, vw: number, vh: number): void {
  fillRect(vx, vy, vw, vh, [30, 44, 66]);
  // table
  fillRect(vx + 40, vy + 30, vw - 80, 10, [120, 96, 64]);
  // chairs
  for (let i = 0; i < 5; i++) {
    const cx = vx + 52 + i * 56;
    fillRect(cx, vy + 8, 26, 22, [190, 184, 164]);
    fillRect(cx + 4, vy + 30, 4, 12, [150, 144, 124]);
    fillRect(cx + 18, vy + 30, 4, 12, [150, 144, 124]);
  }
  // one tipped chair
  fillRect(vx + vw - 46, vy + 34, 26, 6, [178, 52, 44]);
  // coin motif for the ECB chief
  fillCircle(vx + vw - 30, vy + 12, 9, GOLD);
  drawText(vx + vw - 34, vy + 9, 'E', 1, INK);
}

// Bogor mine: flooded shaft in the rain, miner's helmet.
function visualMine(vx: number, vy: number, vw: number, vh: number): void {
  fillRect(vx, vy, vw, vh, [58, 44, 30]);
  // rain
  for (let i = 0; i < 14; i++) {
    const rx = vx + 12 + ((i * 23) % (vw - 24));
    const ry = vy + 4 + ((i * 11) % 20);
    line(rx, ry, rx - 3, ry + 8, [180, 190, 200]);
  }
  // shaft
  fillRect(vx + 130, vy + 6, 62, vh - 6, [16, 14, 12]);
  // water line
  fillRect(vx + 130, vy + 34, 62, 4, [64, 120, 160]);
  fillRect(vx + 134, vy + 42, 54, 3, [64, 120, 160]);
  // helmet
  fillCircle(vx + 52, vy + 40, 12, [232, 178, 44]);
  fillRect(vx + 38, vy + 40, 28, 5, [232, 178, 44]);
  // pump hose
  line(vx + 210, vy + 10, vx + 260, vy + 44, [150, 150, 140]);
  line(vx + 260, vy + 44, vx + 300, vy + 30, [150, 150, 140]);
}

// Gaza: damaged block at dawn, smoke.
function visualGaza(vx: number, vy: number, vw: number, vh: number): void {
  fillRect(vx, vy, vw, vh, [46, 40, 52]);
  // dawn band
  fillRect(vx, vy, vw, 12, [214, 150, 92]);
  // buildings
  fillRect(vx + 24, vy + 18, 54, 40, [24, 22, 28]);
  fillRect(vx + 96, vy + 26, 66, 32, [30, 26, 32]);
  fillRect(vx + 180, vy + 14, 48, 44, [24, 22, 28]);
  fillRect(vx + 246, vy + 24, 52, 34, [30, 26, 32]);
  // lit windows
  fillRect(vx + 34, vy + 26, 6, 6, GOLD);
  fillRect(vx + 58, vy + 38, 6, 6, GOLD);
  fillRect(vx + 112, vy + 34, 6, 6, GOLD);
  fillRect(vx + 256, vy + 32, 6, 6, GOLD);
  // smoke
  fillCircle(vx + 130, vy + 12, 7, [150, 150, 148]);
  fillCircle(vx + 142, vy + 6, 5, [170, 170, 168]);
  fillCircle(vx + 196, vy + 8, 6, [150, 150, 148]);
}

// Kim: paused missile convoy, frozen pipeline.
function visualKim(vx: number, vy: number, vw: number, vh: number): void {
  fillRect(vx, vy, vw, vh, [34, 30, 44]);
  // pipeline
  fillRect(vx + 10, vy + 14, vw - 20, 8, [120, 130, 140]);
  fillRect(vx + 10, vy + 22, vw - 20, 2, [90, 100, 110]);
  // missile on a carrier, nose left
  const mx = vx + 60;
  const my = vy + 34;
  fillRect(mx, my, 90, 10, [200, 200, 195]);
  fillTriangle(mx - 16, my, mx, my - 5, mx, my + 15, [200, 200, 195]);
  fillRect(mx + 90, my - 3, 8, 16, [160, 160, 155]);
  // carrier wheels
  fillCircle(mx + 20, my + 18, 5, INK);
  fillCircle(mx + 60, my + 18, 5, INK);
  // pause bars over the convoy
  fillRect(vx + vw - 64, vy + 8, 8, 34, GOLD);
  fillRect(vx + vw - 48, vy + 8, 8, 34, GOLD);
  // snow dots
  fillRect(vx + 24, vy + 8, 3, 3, WHITE);
  fillRect(vx + 220, vy + 44, 3, 3, WHITE);
  fillRect(vx + 280, vy + 10, 3, 3, WHITE);
}

// ---------------------------------------------------------------------------
// Layout: masthead, lead panel, 3x2 grid, footer
// ---------------------------------------------------------------------------

function draw(): void {
  fillRect(0, 0, W, H, CREAM);

  // ---- masthead ----
  fillRect(0, 0, W, 84, NAVY);
  drawText(24, 26, 'THE WORLD TODAY', 4, WHITE);
  drawText(W - 24 - textWidth('FRIDAY, 27 NOVEMBER 2026', 2), 20, 'FRIDAY, 27 NOVEMBER 2026', 2, WHITE);
  drawText(W - 24 - textWidth('SEVEN STORIES - ONE DAY', 2), 46, 'SEVEN STORIES - ONE DAY', 2, GOLD);
  fillRect(0, 84, W, 4, GOLD);

  // ---- lead panel: Kuwait ----
  const lx = MARGIN;
  const ly = 96;
  const lw = W - MARGIN * 2;
  const lh = 330;
  fillRect(lx, ly, lw, lh, SLATE);
  fillRect(lx, ly, lw, 4, GOLD);
  const tx = lx + 20;
  let cy = ly + 20;
  drawText(tx, cy, 'GULF - ATTACK THURSDAY, REACTIONS FRIDAY', 2, GOLD);
  cy += 26;
  drawText(tx, cy, '2 ITALIANS KILLED IN', 5, WHITE);
  cy += 38;
  drawText(tx, cy, 'KUWAIT DRONE ATTACK', 5, WHITE);
  cy += 44;
  drawText(tx, cy, 'IRANIAN DRONES HIT KUWAIT AIR-DEFENCE STATION', 2, WHITE);
  cy += 20;
  drawText(tx, cy, 'ITALY LODGES PROTEST - VON DER LEYEN CONDEMNS', 2, WHITE);
  cy += 20;
  drawText(tx, cy, 'TEHRAN DENIES - OFFERS JOINT INVESTIGATION', 2, WHITE);
  cy += 20;
  drawText(tx, cy, '2 MORE WOUNDED - A KUWAITI AND A PAKISTANI', 2, [200, 205, 214]);
  // lead visual, right side
  visualLead(lx + 640, ly + 24, lw - 660, lh - 48);

  // ---- grid: 3 columns x 2 rows ----
  const cols = [MARGIN, MARGIN + COL_W + GRID_GAP, MARGIN + 2 * (COL_W + GRID_GAP)];
  const rows = [440, 440 + ROW_H + 8];

  // Row 1
  panel(cols[0], rows[0], BLUE, 'USA - RUSSIA', ['TRUMP TO PUTIN:', 'PULL BACK'], 'BLOODBATH', 5, RED, [
    'PUTIN WELCOME AT G20',
    'FLORIDA 14-15 DEC',
    "ZELENSKYY: 'MY FRIEND'",
    "IS 'STRANGE'",
    "KUSHNER: 'A DEADLOCK'",
  ], visualTrump);
  panel(cols[1], rows[0], RED, 'UNITED KINGDOM', ['UK WRITES TO', '100,000 VETERANS'], '100,000', 5, RED, [
    'FIRST RESERVE CHECK SINCE',
    'COLD WAR',
    'NOT A CALL-UP - REPLIES',
    'DUE 23 DEC',
  ], visualEnvelope);
  panel(cols[2], rows[0], [36, 74, 122], 'EUROPEAN UNION', ['EU SUMMIT', 'COLLAPSES'], '€1.582TN', 4, [36, 74, 122], [
    'NO BUDGET DEAL',
    '7 STATES WALK OUT',
    'NEW ECB CHIEF: DE COS',
    'UKRAINE €45BN LOAN',
    'DELAYED TO DEC',
  ], visualChairs);

  // Row 2
  panel(cols[0], rows[1], BROWN, 'INDONESIA', ['13 DEAD, 13', 'MISSING IN', 'BOGOR MINE FLOOD'], '13 DEAD', 4, BROWN, [
    'ILLEGAL GOLD MINE',
    'ALL 13 BODIES IDENTIFIED',
    'CRIMINAL PROBE OPEN',
    'SEARCH DAY 3',
  ], visualMine);
  panel(cols[1], rows[1], [150, 60, 48], 'MIDDLE EAST', ['HAMAS WEIGHS', 'RESPONSE'], '1 KILLED FRI', 4, [150, 60, 48], [
    "THURSDAY'S 10 ONLY",
    'BACKGROUND',
    '1,705 DEAD SINCE',
    'CEASEFIRE BEGAN',
  ], visualGaza);
  panel(cols[2], rows[1], PURPLE, 'NORTH KOREA', ['KIM FREEZES AID', 'TO RUSSIA'], 'KN-23 PAUSED', 4, PURPLE, [
    "UKRAINE'S INTEL SAYS",
    'KN-23 + SHELLS PAUSED',
    'RUSSIAN FLIGHTS BANNED',
    '8,500-50,000 TROOP',
    'REQUEST ON HOLD',
  ], visualKim);

  // ---- footer ----
  drawTextCentred(W / 2, 988, 'SOURCES: REUTERS - AP - BBC - PNN - CONSILIUM - BASARNAS', 2, MUTED);
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

draw();

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'entry.png'), encodePng(pixels, W, H));
