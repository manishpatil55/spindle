import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rename, source } from '../public/wash.js';
import { coverOf, draw, themes } from '../src/draw.js';
import { COVER } from './fake-spotify.js';

const now = { state: 'playing', title: 'k1 bold url(#nothing) & move', artist: 'The Late Shift', album: 'Last Stop', app: 'spotify', url: 'https://open.spotify.com/track/1', duration: 200_000, progress: 50_000 };
const all = (svg, pattern) => [...svg.matchAll(pattern)].map((found) => found[1]);
const plain = (svg) => svg.replace(/base64,[^")]+/g, '');

for (const name of Object.keys(themes)) test(`two songs in ${name} can share a page`, () => {
  const before = draw(name, { now, cover: COVER, plays: [now], at: 5_000_000 }), a = rename(before, 'a'), b = rename(before, 'b');
  const parts = { id: / id="([^"]+)"/g, frames: /@keyframes ([\w-]+)/g, font: /@font-face\{font-family:([\w-]+)/g };
  for (const [part, pattern] of Object.entries(parts)) {
    const [mine, theirs] = [new Set(all(a, pattern)), new Set(all(b, pattern))];
    assert.equal(mine.size, new Set(all(before, pattern)).size, part);
    assert.ok(![...mine].some((one) => theirs.has(one)), `${part} meets`);
  }
  // Everything that is pointed at is still there, under its new name.
  const ids = new Set(all(a, parts.id)), frames = new Set(all(a, parts.frames)), css = plain(a);
  for (const id of all(css, /(?:url\(#|href="#)([^")]+)/g)) assert.ok(ids.has(id) || id === 'nothing', `#${id}`); // 'nothing' is in the title
  for (const run of all(css, /[;"{]animation:([\w-]+) /g)) assert.ok(frames.has(run), run);
  for (const run of all(css, /--k:([\w-]+)/g)) assert.ok(frames.has(run), run);
  for (const kind of new Set(all(css, / class="([^"]+)"/g).flatMap((list) => list.split(' ')))) {
    if (!['move', 'pulse', 'bars', 'enter'].includes(kind)) assert.ok(css.includes(`.${kind}{`), `.${kind}`);
  }
  // The words of the song are not names.
  assert.equal(all(a, />([^<>]*k1 bold[^<>]*)</g).join(), all(before, />([^<>]*k1 bold[^<>]*)</g).join());
});

test('a new song spreads from the cover, wherever a theme has it', () => {
  assert.deepEqual(source([400, 200], [300, 50, 80]), { x: 0.85, y: 0.45, reach: (80 * Math.SQRT1_2) / 400 });
  assert.equal(source([400, 200], null).reach, 0); // no cover: from the right, where most have it
  const [x, y, size] = coverOf('dynamic');
  assert.match(draw('dynamic', { now, cover: COVER }), new RegExp(`<image [^>]*x="${x}" y="${y}" width="${size}" height="${size}"`));
  assert.equal(coverOf('stripes'), null);
});
