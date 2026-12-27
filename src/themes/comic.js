import { mix, shade } from '../palette.js';
import { n, range } from '../sheet.js';

/** A burst with this many points. */
const burst = (x, y, points, out, inside, dice) => `M${Array.from({ length: points * 2 }, (_, i) => {
  const angle = (i / points) * Math.PI, far = (i % 2 ? inside : out) * dice.between(0.92, 1.08);
  return `${n(x + Math.cos(angle) * far * 1.5)} ${n(y + Math.sin(angle) * far)}`;
}).join('L')}Z`;

export default {
  name: 'Comic strip', group: 'Paper', size: [480, 326],
  about: 'The title gets the splash panel. Ink dots fill the sky behind it as the story moves on.',
  draw(s) {
    const { c } = s, ink = '#141217', sky = mix(c.pop, '#ffffff', 0.62), loud = c.second === c.ink ? '#ffd84a' : shade(c.second, 0.04);
    const { size, lines } = s.fit(s.title, 'comic', 320, [76, 66, 56, 46, 38, 32], 2), step = size * 0.96, top = 100 - ((lines.length - 1) * step) / 2 + size * 0.34;
    const frame = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`, edge = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${ink}" stroke-width="4"/>`;
    const word = (extra) => lines.map((line, i) => s.text(line, 'comic', size, 240, top + i * step, { anchor: 'middle', ...extra })).join('');
    return `<rect x=".5" y=".5" width="479" height="325" rx="6" fill="${s.bare ? 'none' : '#fdfdfb'}" stroke="${s.border === c.body ? '#d9d9d4' : s.border}"/>`
      + `<pattern id="ink" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="4.500" cy="4.500" r="2.900" fill="${c.pop}"/></pattern><clipPath id="splash"><rect x="14" y="14" width="452" height="176"/></clipPath>`
      + `<g clip-path="url(#splash)">${frame(14, 14, 452, 176, sky)}${s.reveal(14, 14, 452, 176, frame(14, 14, 452, 176, 'url(#ink)'))}`
      + `<path d="${burst(244, 102, 15, 118, 82, s.dice)}" fill="${ink}" transform="translate(6 6)"/><g transform="translate(240 100)"><g ${s.pulse((level) => `transform:scale(${n(0.94 + 0.12 * level)})`)}><path d="${burst(0, 0, 15, 116, 82, s.dice)}" fill="${loud}" stroke="${ink}" stroke-width="3.500" stroke-linejoin="round"/></g></g></g>`
      + `<g transform="rotate(-4 240 100)">${word({ fill: ink, extra: `stroke="${ink}" stroke-width="11" stroke-linejoin="round"` })}${word({ fill: '#fff' })}</g>${edge(14, 14, 452, 176)}`
      + frame(14, 202, 110, 110, ink) + s.cover(16, 204, 106) + edge(14, 202, 110, 110)
      + frame(136, 202, 330, 110, c.pop)
      + `<path d="M160 216H400A14 14 0 0 1 414 230V262A14 14 0 0 1 400 276H214L176 298L186 276H160A14 14 0 0 1 146 262V230A14 14 0 0 1 160 216Z" fill="#fff" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>`
      + s.text(s.artist, 'comic', 27, 280, 256, { room: 236, fill: ink, anchor: 'middle' })
      + edge(136, 202, 330, 110) + s.logo(428, 218, 24, c.on_pop)
      + (s.playing ? s.clock('comic', 24, 452, 300, { fill: c.on_pop, anchor: 'end' }) : s.text(s.brief, 'comic', 20, 452, 299, { fill: c.on_pop, anchor: 'end' }));
  },
};
