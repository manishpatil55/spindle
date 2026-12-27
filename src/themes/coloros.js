import { glow } from '../glow.js';
import { n } from '../sheet.js';

export default {
  name: 'ColorOS', group: 'Android style', size: [220, 224],
  about: 'The music tile of OPPO and OnePlus phones: frosted glass, with a slider as thick as a finger.',
  draw(s) {
    const { c, art } = glow(s, { round: 38, left: 0.45, below: 0.3, all: 0.3 }), timed = s.length && !s.resting;
    return art
      + s.cover(24, 24, 70, 8) + s.logo(170, 26, 26, c.ink)
      + s.text(s.title, 'strong', 19, 24, 126, { room: 172, fill: c.ink }) + s.text(s.artist, 'system', 14.5, 24, 147, { room: 172, fill: c.soft })
      + `<clipPath id="slider"><rect x="24" y="162" width="172" height="14" rx="7"/></clipPath><g clip-path="url(#slider)"><rect x="24" y="162" width="172" height="14" fill="${c.ink}" fill-opacity=".22"/>`
      + (s.playing && !s.length ? `<rect x="24" y="162" width="172" height="14" fill="${c.ink}" ${s.pulse((level) => `opacity:${n(0.5 + 0.5 * level)}`, { band: 'level', beats: 2 })}/>` : s.resting ? '' : `<g transform="translate(-148 0)"><rect y="162" width="172" height="14" fill="${c.ink}" ${s.along((share) => `transform:translateX(${n(172 * share)}px)`)}/></g>`) + '</g>'
      + (timed && s.playing
        ? s.clock('system', 12, 24, 198, { fill: c.soft }) + s.text(s.total, 'system', 12, 196, 198, { fill: c.soft, anchor: 'end' })
        : s.text(s.playing ? 'Playing' : s.status, 'system', 12, 24, 198, { room: 172, fill: c.soft }));
  },
};
