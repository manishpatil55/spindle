import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import jpeg from 'jpeg-js';
import { contrast, fromCover, scheme } from '../src/palette.js';
import { canDraw, face, width } from '../src/text.js';
import { pixels, shrink } from '../src/picture.js';
import { COVER } from './fake-spotify.js';

/** A JPEG of equal vertical stripes. */
export function stripes(...colours) {
  const data = Buffer.alloc(120 * 120 * 4);
  for (let i = 0; i < 120 * 120; i++) data.set([...colours[Math.min(Math.floor(((i % 120) * colours.length) / 120), colours.length - 1)], 255], i * 4);
  return jpeg.encode({ width: 120, height: 120, data }, 95).data;
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

test('reads PNG and JPEG covers', () => {
  const png = pixels(COVER);
  assert.deepEqual([png.width, png.height], [320, 320]);
  assert.deepEqual([...png.data.slice(0, 3)], [22, 32, 74]); // the night sky, top left
  assert.equal(pixels(stripes([9, 9, 9])).width, 120);
  assert.equal(pixels(Buffer.from('<html>')), null);
  assert.equal(pixels(COVER.subarray(0, 900)), null);
});

const COVERS = {
  'red and blue': stripes([200, 40, 40], [20, 60, 160]), black: stripes([0, 0, 0]), white: stripes([255, 255, 255]),
  grey: stripes([128, 128, 128]), yellow: stripes([255, 230, 0]), navy: stripes([10, 12, 60]), 'no cover': null, 'not a picture': Buffer.from('nope'),
};
test('words are readable on the body for every cover, mode and body colour', () => {
  for (const [name, cover] of Object.entries(COVERS)) for (const mode of ['dark', 'light']) for (const body of [null, '#181414', '#ffffff', '#808080', '#8b0000']) {
    const c = fromCover(cover, mode, body), where = `${name}, ${mode}, ${body}`;
    assert.ok(contrast(c.ink, c.body) >= 4.5, where);
    assert.ok(contrast(c.soft, c.body) >= 4.5, where);
    assert.ok(contrast(c.accent, c.body) >= 3, where);
    assert.ok(contrast(c.second, c.body) >= 3, where);
    assert.ok(contrast(c.on_pop, c.pop) >= 4.5, where);
    if (body) assert.equal(c.body, body);
  }
});
test('the body takes the colour that covers most of the picture', () => {
  const c = fromCover(stripes([22, 32, 74], [22, 32, 74], [226, 67, 46]));
  assert.ok(rgb(c.body)[2] > rgb(c.body)[0]);
  assert.ok(rgb(c.pop)[0] > rgb(c.pop)[2]);
});

test('measures words, including scripts the font lacks', () => {
  assert.ok(width('Night Bus Home', 'bold', 20) > width('Night Bus', 'bold', 20));
  assert.ok(width('夜行バス', 'bold', 20) >= 78);
  assert.ok(canDraw('Beyoncé', 'mono') && !canDraw('夜行', 'mono'));
});
test('embeds a font holding only the letters used', () => {
  const css = face('bold', 'Night Bus');
  assert.ok(css.length < 7000, `${css.length} characters`);
  const woff = Buffer.from(css.match(/base64,([^)]+)\)/)[1], 'base64');
  assert.equal(woff.toString('latin1', 0, 4), 'wOFF');
  assert.equal(woff.readUInt32BE(8), woff.length);
  const tables = {};
  for (let i = 0; i < woff.readUInt16BE(12); i++) {
    const at = 44 + i * 20, [offset, packed, full] = [4, 8, 12].map((n) => woff.readUInt32BE(at + n));
    const raw = woff.subarray(offset, offset + packed);
    tables[woff.toString('latin1', at, at + 4)] = packed < full ? inflateSync(raw) : raw;
    assert.equal((packed < full ? inflateSync(raw) : raw).length, full);
  }
  assert.ok(tables.glyf.length < 4000);
  assert.equal(face('bold', '夜行'), '');
});

test('shrinks a cover to what a widget needs', () => {
  const side = 640, data = Buffer.alloc(side * side * 4);
  for (let i = 0; i < side * side; i++) data.set([...(i % side < side / 2 ? [200, 30, 30] : [30, 30, 200]).map((v) => v + ((i * 7919) % 41) - 20), 255], i * 4);
  const big = jpeg.encode({ width: side, height: side, data }, 95).data, less = shrink(big), small = pixels(less);
  assert.ok(big.length > 60_000 && less.length < 60_000, `${big.length} to ${less.length}`);
  assert.deepEqual([small.width, small.height], [300, 300]);
  const at = (x) => [...small.data.subarray((150 * 300 + x) * 4, (150 * 300 + x) * 4 + 3)];
  assert.ok(at(20)[0] > 170 && at(20)[2] < 60 && at(280)[0] < 60 && at(280)[2] > 170);
  assert.equal(shrink(COVER), COVER); // small enough already
});

test('the dynamic colours follow the cover, and words stay readable on all of them', () => {
  const covers = { red: stripes([200, 40, 30], [30, 20, 20]), blue: stripes([30, 80, 200], [240, 240, 250]), grey: stripes([30, 30, 30], [200, 200, 200]), yellow: stripes([250, 220, 40], [250, 230, 90]), none: null };
  for (const mode of ['dark', 'light']) {
    for (const [name, cover] of Object.entries(covers)) for (const body of [null, '#14122b', '#ffffff']) {
      const c = scheme(cover, mode, body);
      for (const part of ['base', 'turn', 'near', 'far']) {
        assert.ok(contrast(c.ink, c[part]) >= 4.5, `${name} ${mode} ${body} ink on ${part}: ${contrast(c.ink, c[part])}`);
        assert.ok(contrast(c.soft, c[part]) >= 3, `${name} ${mode} ${body} soft on ${part}: ${contrast(c.soft, c[part])}`);
      }
      assert.ok(contrast(c.line, c.base) >= 3 && contrast(c.line, c.turn) >= 3, `${name} ${mode} ${body} line`);
      if (body) assert.equal(c.base, body);
    }
    const [red, blue, grey] = ['red', 'blue', 'grey'].map((name) => rgb(scheme(covers[name], mode).base));
    assert.ok(red[0] > red[2] + 25 && blue[2] > blue[0] + 25, `${mode}: ${red} and ${blue}`);
    assert.ok(Math.max(...grey) - Math.min(...grey) < 12, `${mode}: ${grey}`);
  }
});
