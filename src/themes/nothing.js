import { n, range } from '../sheet.js';

const DOT = 4.4, LEFT = 146, RED = '#d71921';
// Digits four dots wide and seven high, one number per row of dots.
const DIGITS = [[6, 9, 9, 9, 9, 9, 6], [2, 6, 2, 2, 2, 2, 7], [6, 9, 1, 2, 4, 8, 15], [6, 9, 1, 6, 1, 9, 6], [1, 3, 5, 9, 15, 1, 1], [15, 8, 14, 1, 1, 9, 6], [6, 8, 8, 14, 9, 9, 6], [15, 1, 1, 2, 2, 4, 4], [6, 9, 9, 6, 9, 9, 6], [6, 9, 9, 7, 1, 1, 6]];
const dot = (x, y, r = DOT * 0.41) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0`;
const digit = (value, top) => DIGITS[value].flatMap((row, y) => [8, 4, 2, 1].map((bit, x) => (row & bit ? dot((x + 0.5) * DOT, top + (y + 0.5) * DOT) : ''))).join('');

/** A round field of dots, like the one on the back of the phone. The sound spreads from its middle. */
function matrix(s, x, y, ink, accent) {
  const rings = Array.from({ length: 7 }, () => ''), pitch = 5.4;
  for (let row = -5; row <= 5; row++) for (let column = -5; column <= 5; column++) {
    const far = Math.hypot(row, column);
    if (far < 5.6) rings[Math.min(Math.round(far), 6)] += dot(column * pitch, row * pitch, 1.9);
  }
  return `<g transform="translate(${x} ${y})">${rings.map((d, i) => (d ? `<path d="${d}" fill="${i < 2 ? accent : ink}" ${s.pulse((level) => `opacity:${n(0.2 + 0.8 * Math.min(Math.max(level * 2 - i * 0.17, 0), 1))}`, { band: Math.min(i * 2, 15), rest: s.shown ? 0.4 : 0 })}/>` : '')).join('')}</g>`;
}

export default {
  name: 'Nothing', group: 'Android style', size: [400, 146],
  about: 'In the manner of Nothing OS: plain black or white, a clock made of dots, and a field of lights. The one bright colour comes from the cover.',
  draw(s) {
    const ground = s.chosen || (s.mode === 'light' ? '#ffffff' : '#000000'), c = s.on(ground, s.mode), rgb = [1, 3, 5].map((i) => parseInt(c.pop.slice(i, i + 2), 16));
    const accent = Math.max(...rgb) - Math.min(...rgb) < 40 && !s.chosen ? RED : c.accent; // a grey cover has no colour to give
    let x = LEFT;
    const time = s.playing && s.length ? s.digits().map((d) => {
      const at = x;
      x += d.colon ? DOT * 3 : DOT * 5;
      if (d.colon) return `<path d="${dot(at + DOT, 76 + DOT * 2.5)}${dot(at + DOT, 76 + DOT * 4.5)}" fill="${c.ink}"/>`;
      return d.reel(at, 76, DOT * 4, DOT * 7, (faces) => `<path d="${range(faces + 1, (i) => digit(i % faces, i * DOT * 7))}" fill="${c.ink}"/>`);
    }).join('') : s.text(s.playing ? 'Playing' : s.status, 'system', 14, LEFT, 98, { room: 160, fill: c.soft });
    const dots = 53, step = 236 / dots, row = range(dots, (i) => dot(LEFT + (i + 0.5) * step, 124, 1.5));
    const line = s.resting ? `<path d="${row}" fill="${c.ink}" fill-opacity=".25"/>`
      : `<path d="${row}" fill="${c.ink}" fill-opacity=".25"/>${s.length ? s.reveal(LEFT, 120, 236, 8, `<path d="${row}" fill="${c.ink}"/>`) + `<g transform="translate(${LEFT} 124)"><g ${s.along((share) => `transform:translateX(${n(236 * share)}px)`)}><circle r="3.600" fill="${accent}"/></g></g>` : `<path d="${row}" fill="${c.ink}"/>`}`;
    return `<rect x=".5" y=".5" width="399" height="145" rx="24" fill="${s.bare ? 'none' : ground}" stroke="${s.edge || (s.bare ? 'none' : s.mode === 'light' ? '#dcdce0' : '#26262a')}"/>`
      + s.cover(18, 18, 110)
      + s.text(s.title, 'strong', 18, LEFT, 36, { room: 194, fill: c.ink }) + s.text(s.artist, 'system', 14, LEFT, 57, { room: 168, fill: c.soft })
      + time + line + matrix(s, 352, 84, c.ink, accent) + s.logo(356, 16, 24, c.ink);
  },
};
