import { hues } from '../palette.js';
import { n, range } from '../sheet.js';

const EDGE = 'M200 3H356A43 43 0 0 1 356 89H44A43 43 0 0 1 44 3H200', TALL = [0.42, 0.72, 1, 0.62, 0.9, 0.5, 0.34];

export default {
  name: 'Island', group: 'Apple style', size: [400, 92],
  about: 'The black pill at the top of an iPhone, opened up. Its sound bars take the colours of the cover, and the song runs once around the edge.',
  draw(s) {
    const ground = s.chosen || '#000000', lit = s.on(ground), track = s.edge || (s.bare || ground !== '#000000' ? lit.ink : '#ffffff'), colours = hues(s.art, ground, 4);
    // The bars grow from their middle, both ways, like the ones on the phone.
    const bars = range(TALL.length, (i) => `<g transform="translate(${n(296 + i * 5.6)} 46)"><rect x="-1.700" y="-15" width="3.400" height="30" rx="1.700" fill="${colours[Math.floor((i / TALL.length) * 4)]}" ${s.pulse((level) => `transform:scaleY(${n(0.14 + 0.86 * TALL[i] * level)})`, { band: [2, 5, 0, 7, 3, 10, 14][i], rest: s.shown ? 0.3 : 0 })}/></g>`);
    return `<rect x="1.500" y="1.500" width="397" height="89" rx="44.500" fill="${ground}"/><path d="${EDGE}" fill="none" stroke="${track}" stroke-opacity="${s.edge ? 1 : 0.16}" stroke-width="3"/>`
      + (s.playing && !s.length ? `<path d="${EDGE}" fill="none" stroke="${lit.accent}" stroke-width="3"/>` : s.resting ? '' : s.trace(EDGE, `stroke="${lit.accent}" stroke-width="3" stroke-linecap="round"`))
      + s.cover(28, 18, 56, 8)
      + s.text(s.title, 'strong', 17, 98, 42, { room: 182, fill: lit.ink })
      + s.text(s.playing ? s.artist : `${s.artist}${s.brief ? `, ${s.brief.toLowerCase()}` : ''}`, 'system', 14.5, 98, 63, { room: 182, fill: lit.soft })
      + bars + s.logo(346, 33, 26, lit.ink);
  },
};
