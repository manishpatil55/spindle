// Fonts for the drawings.
//
// GitHub shows a picture without letting it load anything, so each drawing carries its own font,
// cut down to the letters it uses. Letters a font lacks fall back to the reader's own fonts.
import { deflateSync } from 'node:zlib';
import { asset } from './assets.js';

const fonts = new Map();
const faces = new Map();

function open(name) {
  if (fonts.has(name)) return fonts.get(name);
  const file = asset(`src/fonts/${name}.ttf`), tables = {};
  for (let i = 0; i < file.readUInt16BE(4); i++) {
    const at = 12 + i * 16, offset = file.readUInt32BE(at + 8);
    tables[file.toString('latin1', at, at + 4)] = file.subarray(offset, offset + file.readUInt32BE(at + 12));
  }
  const em = tables.head.readUInt16BE(18), longOffsets = tables.head.readInt16BE(50) === 1;
  const measured = tables.hhea.readUInt16BE(34), glyphs = letters(tables.cmap);
  const advance = (glyph) => tables.hmtx.readUInt16BE(Math.min(glyph, measured - 1) * 4) / em;
  const start = (glyph) => (longOffsets ? tables.loca.readUInt32BE(glyph * 4) : tables.loca.readUInt16BE(glyph * 2) * 2);
  const font = { tables, glyphs, advance, start, count: tables.maxp.readUInt16BE(4) };
  fonts.set(name, font);
  return font;
}

/** Map of code point to glyph, from the font's character map (format 4 or 12). */
function letters(cmap) {
  const map = new Map();
  for (let i = 0; i < cmap.readUInt16BE(2); i++) {
    const at = cmap.readUInt32BE(8 + i * 8), format = cmap.readUInt16BE(at);
    if (format === 12) {
      for (let g = 0; g < cmap.readUInt32BE(at + 12); g++) {
        const [first, last, glyph] = [16, 20, 24].map((n) => cmap.readUInt32BE(at + n + g * 12));
        for (let code = first; code <= last; code++) map.set(code, glyph + code - first);
      }
    } else if (format === 4) {
      const n = cmap.readUInt16BE(at + 6) / 2, word = (k, s) => at + 14 + (k * n + s) * 2 + (k ? 2 : 0);
      for (let s = 0; s < n; s++) {
        const last = cmap.readUInt16BE(word(0, s)), first = cmap.readUInt16BE(word(1, s)), delta = cmap.readUInt16BE(word(2, s)), range = cmap.readUInt16BE(word(3, s));
        for (let code = first; code <= last && code < 0xffff; code++) {
          let glyph = code;
          if (range) glyph = cmap.readUInt16BE(word(3, s) + range + (code - first) * 2);
          if (!range || glyph) glyph = (glyph + delta) & 0xffff;
          if (glyph) map.set(code, glyph);
        }
      }
    }
  }
  return map;
}

/** How wide the words will be. Exact for the fonts here, a little generous for others. */
export function width(words, font, size) {
  const { glyphs, advance } = open(font);
  let total = 0;
  for (const letter of words) {
    const glyph = glyphs.get(letter.codePointAt(0));
    if (glyph !== undefined) total += advance(glyph);
    else if (/[\p{Mn}\p{Cf}]/u.test(letter)) continue;
    else total += /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{Emoji_Presentation}\uff00-\uffef]/u.test(letter) ? 1.1 : 0.7;
  }
  return total * size;
}

export const canDraw = (words, font) => [...words].every((letter) => open(font).glyphs.has(letter.codePointAt(0)));

/** A CSS @font-face holding just these letters, or nothing if the font has none of them. */
export function face(name, words) {
  const { glyphs } = open(name);
  const used = [...new Set(words)].filter((letter) => glyphs.has(letter.codePointAt(0))).sort().join('');
  if (!used.trim()) return '';
  const key = name + used;
  if (!faces.has(key)) {
    if (faces.size > 400) faces.clear();
    faces.set(key, `@font-face{font-family:w-${name};src:url(data:font/woff;base64,${cut(name, used).toString('base64')})}`);
  }
  return faces.get(key);
}

/** The font with every outline it does not need emptied, packed as WOFF. */
function cut(name, used) {
  const { tables, glyphs, start, count } = open(name), keep = new Set([0]);
  const add = (glyph) => {
    if (keep.has(glyph)) return;
    keep.add(glyph);
    const shape = tables.glyf.subarray(start(glyph), start(glyph + 1));
    if (!shape.length || shape.readInt16BE(0) >= 0) return;
    for (let at = 10, more = true; more; ) { // an accented letter is built from other glyphs
      const flags = shape.readUInt16BE(at);
      add(shape.readUInt16BE(at + 2));
      at += 4 + (flags & 1 ? 4 : 2) + (flags & 8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0);
      more = Boolean(flags & 0x20);
    }
  };
  for (const letter of used) add(glyphs.get(letter.codePointAt(0)));
  const shapes = [], loca = Buffer.alloc((count + 1) * 4);
  let size = 0;
  for (let glyph = 0; glyph < count; glyph++) {
    loca.writeUInt32BE(size, glyph * 4);
    if (!keep.has(glyph)) continue;
    const shape = tables.glyf.subarray(start(glyph), start(glyph + 1)), padded = Buffer.alloc((shape.length + 3) & ~3);
    shape.copy(padded);
    shapes.push(padded);
    size += padded.length;
  }
  loca.writeUInt32BE(size, count * 4);
  const head = Buffer.from(tables.head);
  head.writeInt16BE(1, 50); // long offsets
  return woff({ ...tables, glyf: Buffer.concat(shapes), loca, head });
}

function woff(tables) {
  const names = Object.keys(tables).sort(), parts = [], directory = Buffer.alloc(names.length * 20);
  let offset = 44 + directory.length, full = 12 + names.length * 16;
  names.forEach((name, i) => {
    const table = tables[name], tight = deflateSync(table, { level: 9 }), body = tight.length < table.length ? tight : table;
    const padded = Buffer.alloc((body.length + 3) & ~3);
    body.copy(padded);
    let sum = 0;
    const even = Buffer.alloc((table.length + 3) & ~3);
    table.copy(even);
    for (let at = 0; at < even.length; at += 4) sum = (sum + even.readUInt32BE(at)) >>> 0;
    directory.write(name, i * 20, 'latin1');
    [offset, body.length, table.length, sum].forEach((v, k) => directory.writeUInt32BE(v, i * 20 + 4 + k * 4));
    parts.push(padded);
    offset += padded.length;
    full += (table.length + 3) & ~3;
  });
  const top = Buffer.alloc(44);
  top.write('wOFF', 0, 'latin1');
  top.writeUInt32BE(0x00010000, 4);
  top.writeUInt32BE(offset, 8);
  top.writeUInt16BE(names.length, 12);
  top.writeUInt32BE(full, 16);
  top.writeUInt16BE(1, 20);
  return Buffer.concat([top, directory, ...parts]);
}
