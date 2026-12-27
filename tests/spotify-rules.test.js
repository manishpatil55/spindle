// Spotify's design rules, https://developer.spotify.com/documentation/design, for every theme.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SaxesParser } from 'saxes';
import { draw, themes } from '../src/draw.js';
import { fromCover, scheme } from '../src/palette.js';
import { COVER } from './fake-spotify.js';

const SONG = { title: 'Night Bus', artist: 'The Late Shift', album: 'Last Stop', url: 'https://open.spotify.com/track/1', duration: 200_000, progress: 50_000, playedAt: null, app: 'spotify' };
const PLAYS = [{ ...SONG, playedAt: 1_000 }, { ...SONG, title: 'Salt Flats', artist: 'Marble Motel', playedAt: 500 }];

/** Every element of a drawing, with the ones it is inside of. */
function read(svg) {
  const parser = new SaxesParser(), open = [], found = [];
  parser.on('error', (error) => { throw error; });
  parser.on('opentag', (tag) => { found.push({ ...tag, inside: [...open], words: '' }); open.push(found.at(-1)); });
  parser.on('text', (words) => { for (const one of open) one.words += words; });
  parser.on('closetag', () => open.pop());
  parser.write(svg).close();
  return found;
}
const looks = function* (name) {
  for (const state of ['playing', 'paused', 'last']) for (const mode of ['dark', 'light']) for (const body of [null, 'none', '#14122b', '#ffffff'])
    yield read(draw(name, { now: { ...SONG, state, playedAt: state === 'last' ? 1_000 : null }, cover: COVER, plays: PLAYS, mode, body, at: 5_000_000 }));
};
const moves = ({ attributes }) => /move|pulse/.test(attributes.class) || /animation/.test(attributes.style);

for (const name of Object.keys(themes)) test(`Spotify's rules: ${name}`, async (t) => {
  await t.test('the logo is there, large enough, black or white, and stands still', () => {
    for (const parts of looks(name)) {
      const [logo, ...others] = parts.filter((one) => one.attributes.id === 'spotify'), root = parts[0].attributes;
      assert.ok(logo && !others.length, 'one logo');
      const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((key) => Number(logo.attributes[key]));
      assert.ok(w >= 24 && w === h, `${w} pixels`); // 21 at the smallest size of a desktop widget
      assert.ok(x >= 0 && y >= 0 && x + w <= Number(root.width) && y + h <= Number(root.height), 'inside the picture');
      assert.match(parts.find((one) => one.inside.at(-1) === logo).attributes.fill, /^#(000000|ffffff)$/);
      assert.ok(!logo.inside.some((one) => moves(one) || one.attributes.transform), 'does not move or turn');
    }
  });
  await t.test('the cover is whole, untouched and still', () => {
    for (const parts of looks(name)) for (const cover of parts.filter((one) => one.name === 'image')) {
      assert.equal(cover.attributes.width, cover.attributes.height);
      const corners = parts.find((one) => `url(#${one.attributes.id})` === cover.attributes['clip-path']);
      const shape = parts.find((one) => one.inside.at(-1) === corners).attributes;
      assert.ok(['4', '8'].includes(shape.rx), `corners of ${shape.rx}`);
      for (const side of ['x', 'y', 'width', 'height']) assert.equal(shape[side], cover.attributes[side], 'not cropped');
      for (const one of [cover, ...cover.inside]) {
        assert.ok(!moves(one), 'does not move');
        for (const effect of ['filter', 'opacity', 'transform', 'mask']) assert.ok(!one.attributes[effect], effect);
        assert.ok(one === cover || !one.attributes['clip-path'], 'not cropped');
      }
    }
  });
  await t.test('names are written as Spotify gives them', () => {
    const words = (parts) => parts[0].words.replace(/\s+/g, '');
    for (const parts of looks(name)) for (const given of ['NightBus', 'TheLateShift']) {
      if (name !== 'board') assert.ok(words(parts).includes(given), given); // the board writes letter by letter; see draw.test.js
    }
  });
  await t.test('leads back to Spotify, and says so with the whole name', () => {
    const title = 'A very long title that no small widget could ever show at once, not even a wide one';
    const parts = read(draw(name, { now: { ...SONG, title, state: 'playing' }, cover: COVER, plays: [{ ...SONG, title }], at: 5_000_000 }));
    const link = parts.find((one) => one.name === 'a'), tip = parts.find((one) => one.name === 'title');
    assert.equal(link.attributes.href, SONG.url);
    assert.ok(tip.words.includes(title) && /Listen on Spotify$/.test(tip.words), tip.words);
  });
});

test('without a cover the background is the one Spotify names', () => {
  assert.equal(fromCover(null).body, '#191414');
  assert.equal(scheme(null).base, '#191414');
});

test('songs from Spotify never stand beside songs from another service', () => {
  const other = { ...SONG, title: 'Elsewhere', app: 'music', url: null, playedAt: 400 };
  for (const name of Object.keys(themes).filter((id) => themes[id].lists)) {
    const label = (now, plays) => read(draw(name, { now, cover: COVER, plays, at: 5_000_000 }))[0].attributes['aria-label'];
    assert.doesNotMatch(label({ ...SONG, state: 'playing' }, [{ ...SONG, playedAt: null }, other]), /Elsewhere/, name);
    assert.doesNotMatch(label({ ...other, state: 'last' }, [other, ...PLAYS]), /Night Bus/, name);
  }
});
