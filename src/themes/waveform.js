import { glow } from '../glow.js';
import { n, range } from '../sheet.js';

const COUNT = 86, STEP = 4, LEFT = 19, MIDDLE = 128;

export default {
  name: 'Waveform', group: 'Simple', size: [380, 180],
  about: 'The whole song as one waveform, with its quiet start, its loud parts and its end, over its own reflection.',
  draw(s) {
    const { c, art } = glow(s, { round: 24, left: 0.4, below: 0.6, all: 0.15 }), { dice } = s;
    // A song comes in parts, some loud and some quiet; within a part every fourth stroke is the strong one.
    const parts = []; let at = 0;
    while (at < COUNT) { const long = Math.round(dice.between(7, 17)); parts.push([at, (parts.length % 2 ? 0.95 : 0.58) * dice.between(0.8, 1.05)]); at += long; }
    const level = (i) => { const k = parts.findLastIndex(([from]) => from <= i), [from, own] = parts[k], last = parts[k - 1]?.[1] ?? 0.2; return own + (last - own) * Math.exp(-(i - from) / 1.4); };
    const tall = Array.from({ length: COUNT }, (_, i) => Math.max(level(i) * (i % 4 ? 0.62 + 0.3 * dice.roll() : 1) * Math.min((COUNT - i) / 9, 1), 0.07) * 42);
    const moves = Array.from({ length: 16 }, (_, i) => s.pulse((v) => `transform:scaleY(${n(0.72 + 0.28 * v)})`, { band: (i * 7) % 16, rest: 0.8 }));
    const wave = range(COUNT, (i) => `<g ${s.when((i + 0.5) / COUNT, `fill:${c.ink};fill-opacity:.3`, `fill:${c.line};fill-opacity:1`)}><g ${moves[i % 16]}><rect x="${n(LEFT + i * STEP)}" y="${n(-tall[i])}" width="2.600" height="${n(tall[i])}" rx="1.300"/><rect x="${n(LEFT + i * STEP)}" y="2" width="2.600" height="${n(tall[i] * 0.42)}" rx="1.300" opacity=".42"/></g></g>`);
    return art + s.cover(18, 18, 64, 8)
      + s.text(s.title, 'strong', 20, 98, 45, { room: 222, fill: c.ink }) + s.text(s.artist, 'system', 15, 98, 68, { room: 222, fill: c.soft })
      + s.logo(338, 18, 24, c.ink)
      + `<g transform="translate(0 ${MIDDLE})">${wave}</g>`
      + (s.playing
        ? s.clock('system', 12, 19, 165, { fill: c.soft }) + s.text(s.total, 'system', 12, 362, 165, { fill: c.soft, anchor: 'end' })
        : s.text(s.status, 'system', 12, 19, 165, { room: 340, fill: c.soft }));
  },
};
