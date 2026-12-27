import { hues } from '../palette.js';
import { n } from '../sheet.js';

const WIDE = 9, COUNT = 5, FOOT = 126, SIDE = 372; // the outermost stripe runs along the foot of the card and up its right side

export default {
  name: 'Stripes', group: 'Simple', size: [392, 146],
  about: 'Five stripes in the colours of the cover, like those on a seventies record sleeve. They run along the card and turn up at its end as the song plays.',
  draw(s) {
    const { c } = s, colours = hues(s.art, s.chosen || c.body, COUNT, 1.8);
    const stripes = colours.map((colour, i) => {
      const bend = 60 - i * WIDE, y = FOOT - i * WIDE, x = SIDE - i * WIDE, d = `M-4 ${y}H${n(x - bend)}A${bend} ${bend} 0 0 0 ${x} ${n(y - bend)}V-4`;
      const whole = `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${WIDE + 0.4}" stroke-opacity="${s.playing && !s.length ? 1 : 0.2}"/>`;
      return whole + (s.resting || !s.length ? '' : `<g ${s.pulse((level) => `opacity:${n(0.72 + 0.28 * level)}`, { band: i * 3, rest: 0.8 })}>${s.trace(d, `stroke="${colour}" stroke-width="${WIDE + 0.4}"`)}</g>`);
    }).join('');
    return s.body({ round: 16 }) + `<clipPath id="card"><rect x="1" y="1" width="390" height="144" rx="15.500"/></clipPath><g clip-path="url(#card)">${stripes}</g>`
      + s.text(s.title, 'bold', 24, 20, 40, { room: 238, fill: c.ink }) + s.text(s.artist, 'medium', 15.5, 20, 64, { room: 200, fill: c.soft })
      + s.logo(276, 20, 26, c.ink)
      + (s.playing ? '' : s.text(s.brief, 'medium', 13, 302, 68, { fill: c.soft, anchor: 'end' }));
  },
};
