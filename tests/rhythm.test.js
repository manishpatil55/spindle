import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ears } from '../src/ears.js';
import { Sheet } from '../src/sheet.js';

const SONG = { state: 'playing', title: 'Night Bus', artist: 'The Late Shift', duration: 200_000, progress: 50_000 };
const sheet = (over) => new Sheet([100, 100], { now: { ...SONG, ...over } });
const grow = (v) => `transform:scaleY(${v})`;
/** The keyframe levels and length of a pulse. */
function pulse(over, options) {
  const s = sheet(over), motion = String(s.pulse(grow, options)), svg = s.page(`<g ${motion}/>`);
  const name = motion.match(/animation:(\w+) ([\d.]+)s/), frames = name && svg.match(new RegExp(`@keyframes ${name[1]}\\{(.*)\\}`))[1];
  return { motion, svg, seconds: name && Number(name[2]), levels: frames ? [...frames.matchAll(/scaleY\(([\d.]+)\)/g)].map((m) => Number(m[1])) : [] };
}

test('a pulse keeps the tempo of the song: four beats to a loop', () => {
  assert.equal(pulse({ tempo: 120 }).seconds, 2);
  assert.equal(pulse({ tempo: 80 }).seconds, 3);
});
test('a loud song moves more than a quiet one', () => {
  const peak = (energy) => Math.max(...pulse({ tempo: 120, energy }).levels);
  assert.ok(peak(0.9) > peak(0.2) + 0.25, `${peak(0.9)} and ${peak(0.2)}`);
});
test('without a known tempo, a song still has a steady one of its own', () => {
  const { tempo } = sheet();
  assert.ok(tempo >= 80 && tempo <= 130);
  assert.equal(sheet().tempo, tempo);
});
test('strange numbers cannot stop or break a pulse', () => {
  for (const wrong of [0, -4, NaN, Infinity, 9999, '1}</style><script>', null]) {
    const { seconds, svg } = pulse({ tempo: wrong, energy: wrong });
    assert.ok(seconds > 1 && seconds < 5, `${wrong}: ${seconds}`);
    assert.ok(!svg.includes('<script') && !svg.includes('NaN'));
  }
});
test('a pulse settles when the music stops', () => {
  for (const state of ['paused', 'last', 'off']) assert.ok(!pulse({ state }).motion.includes('animation:'), state);
});
test('a pulse can follow the real sound instead', () => {
  const { motion, svg } = pulse({}, { band: 3 });
  assert.match(motion, /class="move pulse"/);
  assert.match(motion, /--v:var\(--b3,0\)/);
  const name = motion.match(/--k:(\w+)/)[1];
  assert.ok(svg.includes(`@keyframes ${name}{0%{transform:scaleY(0)}100%{transform:scaleY(1)}}`));
});

/** Sound with a kick on every beat, heard thirty times a second. */
function listen(bpm, seconds, { loud = 0.8, ears = new Ears(), dice = 7 } = {}) {
  const noise = () => ((dice = (dice * 16807) % 2147483647) / 2147483647 - 0.5) * 0.08;
  let heard;
  for (let i = 0; i < seconds * 30; i++) {
    const at = (i / 30) * 1000 + noise() * 60, since = (at / 1000) % (60 / bpm), kick = Math.exp(-since * 9) * loud;
    heard = ears.hear(Array.from({ length: 16 }, (_, b) => Math.max(0, (b < 4 ? kick : kick * 0.4) + 0.1 * loud + noise())), at);
  }
  return { ears, heard };
}
test('finds the tempo of what it hears', () => {
  for (const bpm of [76, 90, 104, 128, 140]) {
    const { ears } = listen(bpm, 14);
    assert.ok(Math.abs(ears.tempo - bpm) <= 2, `${bpm}: ${ears.tempo}`);
  }
});
test('does not claim a tempo for silence, or before it has heard enough', () => {
  assert.equal(listen(120, 3).ears.tempo, null);
  assert.equal(listen(120, 14, { loud: 0 }).ears.tempo, null);
});
test('notices that the song changed', () => {
  const { ears } = listen(128, 14);
  ears.forget();
  assert.equal(ears.tempo, null);
});
test('energy grows with loudness, and the levels stay between 0 and 1', () => {
  const quiet = listen(110, 8, { loud: 0.15 }), loud = listen(110, 8, { loud: 0.9 });
  assert.ok(loud.ears.energy > quiet.ears.energy + 0.2, `${loud.ears.energy} and ${quiet.ears.energy}`);
  assert.equal(loud.heard.length, 16);
  assert.ok(loud.heard.every((v) => v >= 0 && v <= 1));
});
test('ignores anything that is not sixteen numbers', () => {
  const ears = new Ears();
  for (const wrong of [null, 'loud', [1, 2], Array(16).fill('x'), Array(16).fill(NaN)]) assert.equal(ears.hear(wrong, 0), null);
});
