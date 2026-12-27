// Reads covers into pixels, to take colours from them.
import { inflateSync } from 'node:zlib';
import jpeg from 'jpeg-js';

export const isPng = (data) => data?.[0] === 0x89 && data[1] === 0x50;
export const isJpeg = (data) => data?.[0] === 0xff && data[1] === 0xd8;

/** {width, height, data: RGBA bytes}, or null if this is not a picture we can read. */
export function pixels(file) {
  try {
    if (isJpeg(file)) return jpeg.decode(file, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 20, maxMemoryUsageInMB: 256 });
    if (isPng(file)) return png(Buffer.from(file));
  } catch { /* a damaged file */ }
  return null;
}

/** The same picture at most 300 pixels wide and high, or as it was if it is small enough to send. */
export function shrink(file, side = 300) {
  const from = file.length > 60_000 && pixels(file);
  if (!from) return file;
  const by = Math.max(1, Math.max(from.width, from.height) / side), width = Math.round(from.width / by), height = Math.round(from.height / by), data = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sum = [0, 0, 0], right = Math.min(Math.ceil((x + 1) * by), from.width), below = Math.min(Math.ceil((y + 1) * by), from.height);
    let count = 0;
    for (let v = Math.floor(y * by); v < below; v++) for (let u = Math.floor(x * by); u < right; u++, count++) for (let c = 0; c < 3; c++) sum[c] += from.data[(v * from.width + u) * 4 + c];
    data.set(sum.map((all) => all / count), (y * width + x) * 4);
  }
  return jpeg.encode({ width, height, data }, 85).data;
}

/** The file as a link that can sit inside a drawing. */
export function dataLink(file) {
  if (!file) return null;
  const kind = isPng(file) ? 'png' : isJpeg(file) ? 'jpeg' : file[8] === 0x57 && file[9] === 0x45 ? 'webp' : null;
  return kind && `data:image/${kind};base64,${Buffer.from(file).toString('base64')}`;
}

function png(file) {
  let at = 8, head, palette;
  const packed = [];
  while (at < file.length) {
    const size = file.readUInt32BE(at), name = file.toString('latin1', at + 4, at + 8), body = file.subarray(at + 8, at + 8 + size);
    if (name === 'IHDR') head = body;
    if (name === 'PLTE') palette = body;
    if (name === 'IDAT') packed.push(body);
    at += size + 12;
  }
  const width = head.readUInt32BE(0), height = head.readUInt32BE(4), depth = head[8], kind = head[9];
  if (head[12] || width * height > 20e6) return null; // interlaced, or enormous
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind];
  const step = Math.max(1, (channels * depth) >> 3), stride = Math.ceil((width * channels * depth) / 8);
  const raw = inflateSync(Buffer.concat(packed)), rows = Buffer.alloc(stride * height);
  if (raw.length < (stride + 1) * height) return null;
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= step ? rows[y * stride + x - step] : 0, up = y ? rows[(y - 1) * stride + x] : 0;
      const corner = y && x >= step ? rows[(y - 1) * stride + x - step] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      rows[y * stride + x] = raw[y * (stride + 1) + 1 + x] + guess;
    }
  }
  const data = new Uint8Array(width * height * 4);
  const sample = (y, i) => {
    if (depth === 8) return rows[y * stride + i];
    if (depth === 16) return rows[y * stride + i * 2];
    return (rows[y * stride + ((i * depth) >> 3)] >> (8 - depth - ((i * depth) & 7))) & ((1 << depth) - 1);
  };
  const scale = depth < 8 ? 255 / ((1 << depth) - 1) : 1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const to = (y * width + x) * 4, from = x * channels;
    if (kind === 3) data.set(palette.subarray(sample(y, from) * 3, sample(y, from) * 3 + 3), to);
    else if (channels < 3) data.fill(sample(y, from) * scale, to, to + 3);
    else for (let c = 0; c < 3; c++) data[to + c] = sample(y, from + c);
    data[to + 3] = 255;
  }
  return { width, height, data };
}
