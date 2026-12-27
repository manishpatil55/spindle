import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SaxesParser } from 'saxes';
import { draw, themes } from '../src/draw.js';
import { COVER } from './fake-spotify.js';

const SONG = { title: 'Night Bus', artist: 'The Late Shift', album: 'Last Stop', art: 'https://i.scdn.co/a', url: 'https://open.spotify.com/track/1', duration: 200_000, progress: 50_000, playedAt: null, app: 'spotify' };
const MOMENTS = {
  playing: { state: 'playing', ...SONG },
  'just started': { state: 'playing', ...SONG, progress: 0 },
  finished: { state: 'playing', ...SONG, progress: 200_000 },
  paused: { state: 'paused', ...SONG },
  last: { state: 'last', ...SONG, progress: 0, playedAt: 1_000 },
  off: { state: 'off' },
  'no length': { state: 'playing', title: 'Stream', artist: 'Someone', duration: 0, progress: 5_000 },
  'long podcast': { state: 'playing', title: 'Four hours', artist: 'Talk', duration: 14_400_000, progress: 7_000_000 },
};
const TITLES = ['I <3 You & "Me"', '夜行バス', 'रात की बस', '🎧🎧🎧', 'a'.repeat(300), ']]><script>alert(1)</script>', 'tab\there\x07', ''];
const PLAYS = [{ ...SONG, playedAt: 1_000 }, { ...SONG, title: '夜行バス', artist: 'I <3 You', playedAt: null }];

const picture = (theme, now = MOMENTS.playing, options = {}) => draw(theme, { now, cover: now.title ? COVER : null, plays: PLAYS, at: 5_000_000, ...options });

/** The elements of a drawing. Throws if it is not well-formed XML. */
function read(svg) {
  const parser = new SaxesParser(), found = [];
  parser.on('error', (error) => { throw error; });
  parser.on('opentag', (tag) => found.push(tag));
  parser.write(svg).close();
  return found;
}

for (const [name, theme] of Object.entries(themes)) test(name, async (t) => {
  await t.test('has a name, a group and a description for the gallery', () => {
    for (const field of ['name', 'group', 'about']) assert.ok(theme[field], field);
  });
  await t.test('draws every moment', () => {
    for (const [moment, now] of Object.entries(MOMENTS)) for (const mode of ['dark', 'light']) for (const body of [null, 'none']) {
      const svg = picture(name, now, { mode, body, plays: moment === 'off' ? [] : PLAYS }), [root] = read(svg);
      assert.equal(root.name, 'svg', moment);
      assert.ok(Number(root.attributes.width) > 0 && Number(root.attributes.height) > 0, moment);
      const drawing = svg.replace(/base64,[^")]+/g, '');
      for (const slip of ['undefined', 'NaN', 'null', 'Infinity', '[object']) assert.ok(!drawing.includes(slip), `${slip} when ${moment}, ${mode}`);
    }
  });
  await t.test('any title is safe', () => {
    for (const title of TITLES) {
      const song = { ...SONG, title, artist: title, album: title };
      assert.ok(!read(picture(name, { state: 'playing', ...song }, { plays: [song] })).some((tag) => tag.name === 'script'), title);
    }
  });
  await t.test('loads nothing from elsewhere, as GitHub would block it', () => {
    const svg = picture(name);
    for (const [, a, b] of svg.matchAll(/(?:src|href)="([^"]+)"|url\(([^)]+)\)/g)) assert.match(a || b, /^(data:|#|https:\/\/open\.spotify\.com\/)/);
    assert.ok(!/@import/.test(svg));
  });
  await t.test('says what is playing to screen readers', () => {
    assert.match(read(picture(name))[0].attributes['aria-label'], /Night Bus.*The Late Shift/);
  });
  await t.test('stops moving when the music does, and for people who turn motion off', () => {
    const still = 'animation-play-state:paused';
    assert.ok(!picture(name).includes(still) && picture(name, MOMENTS.paused).includes(still));
    assert.ok(picture(name).includes('prefers-reduced-motion'));
    if (name !== 'board' && name !== 'shelf') assert.match(picture(name), /class="[^"]*move/);
  });
  await t.test('shows progress: the picture is different later in the song', () => {
    if (name === 'board' || name === 'shelf' || themes[name].timeless) return;
    const early = picture(name, { ...MOMENTS.playing, progress: 20_000 }), late = picture(name, { ...MOMENTS.playing, progress: 180_000 });
    const resting = (svg) => svg.replace(/animation:[^";}]+/g, '').replace(/@keyframes.*/g, '');
    assert.notEqual(resting(early), resting(late));
  });
  await t.test('a paused song has no line, no place and no time', () => {
    const paused = (progress) => picture(name, { ...MOMENTS.paused, progress });
    assert.equal(paused(20_000), paused(180_000));
    for (const svg of [paused(50_000), picture(name, MOMENTS.last)]) assert.doesNotMatch(svg, />\d+:\d\d</);
  });
  await t.test('uses the chosen border', () => {
    assert.ok(picture(name, MOMENTS.playing, { border: '#ff8801' }).includes('#ff8801'));
  });
  await t.test('shows the Spotify logo for Spotify, and only then', () => {
    assert.ok(picture(name).includes('id="spotify"'));
    const other = picture(name, { ...MOMENTS.playing, app: 'music', url: null });
    assert.ok(!other.includes('id="spotify"') && !/spotify/i.test(read(other)[0].attributes['aria-label']));
  });
  await t.test('stays small enough for a README', () => {
    const size = picture(name).length;
    assert.ok(size < 150_000, `${size} characters`);
  });
});

test('without a known theme it is the dynamic one', () => assert.equal(picture('nope'), picture('dynamic')));
test('the body colour can be chosen', () => assert.ok(picture('card', MOMENTS.playing, { body: '#14122b' }).includes('#14122b')));
test('says how long ago the last song was', () => assert.match(read(picture('card', MOMENTS.last))[0].attributes['aria-label'], /1 hr ago/));
test('the board has room for a whole artist name', () => {
  const settled = [...picture('board').matchAll(/backwards"><tspan[^>]*>(.)<\/tspan>/g)].map((m) => m[1]).join('');
  assert.ok(settled.startsWith('1HNightBusTheLateShift'), settled);
});

// A reel needs an explicit first frame, or it starts from its current digit and lands between two.
test('every clock reel starts from zero and stops on the last second', () => {
  for (const seconds of [59, 187, 239, 599, 3599, 14_399]) {
    const svg = picture('card', { ...MOMENTS.playing, duration: seconds * 1000, progress: 5_000 });
    const reels = [...svg.matchAll(/animation:(\w+) (\d+)s steps\(\d+\) \S+ (\S+) forwards/g)];
    assert.ok(reels.length >= 3);
    for (const [, frames, turn, turns] of reels) {
      assert.match(svg, new RegExp(`@keyframes ${frames}\\{0%\\{transform:none\\}`));
      assert.ok(seconds < turn * turns && turn * turns < seconds + 0.5, `${seconds}: ${turn * turns}`);
    }
  }
});

test('while paused, the dynamic card names the album where the line was', () => {
  const has = (moment, over = {}) => picture('dynamic', { ...MOMENTS[moment], ...over }).includes('>Last Stop<');
  assert.deepEqual([has('playing'), has('paused'), has('last')], [false, true, true]);
  assert.equal(picture('dynamic', { ...MOMENTS.paused, title: 'Last Stop' }).split('>Last Stop<').length, 2, 'a single is not named twice');
});
test('a paused song leaves no empty line behind', () => {
  const bars = (name, moment) => read(picture(name, MOMENTS[moment])).filter(({ name: tag, attributes: { width, height } }) => tag === 'rect' && width >= 160 && height <= 14).length;
  for (const name of ['dynamic', 'coloros', 'oneui', 'frost', 'glass', 'line', 'pocket']) {
    assert.ok(bars(name, 'playing') > 0, `${name} has a line`);
    assert.deepEqual([bars(name, 'paused'), bars(name, 'last')], [0, 0], name);
  }
});
test('a song without a length gets no invented time', () => {
  assert.doesNotMatch(picture('metro', MOMENTS['no length']), />[1-9]:\d\d</);
  for (const name of Object.keys(themes)) {
    const svg = draw(name, { now: { state: 'playing', title: 'Stream', artist: 'Someone', duration: 0, progress: 0 }, cover: COVER });
    assert.doesNotMatch(svg, /NaN|Infinity|undefined/, name);
  }
  assert.match(draw('dynamic', { now: { state: 'playing', title: 'Stream', artist: 'Someone', duration: 0, progress: 0 } }), />Playing</);
  assert.match(draw('dynamic', { now: { state: 'paused', title: 'Stream', artist: 'Someone', duration: 0, progress: 0 } }), />Paused</);
});
