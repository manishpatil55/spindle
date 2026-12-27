import { glow } from '../glow.js';

export default {
  name: 'Plain', group: 'Simple', size: [372, 112], timeless: true,
  about: 'A large cover, a title and an artist in the light of the cover. Nothing else.',
  draw(s) {
    const { c, art } = glow(s, { round: 16, left: 0.35, below: 0.2, all: 0.2 }), lines = s.wrap(s.title, 'strong', 19, 196, 2), top = lines.length > 1 ? 37 : 49;
    return art + s.cover(8, 8, 96, 8)
      + lines.map((line, i) => s.text(line, 'strong', 19, 122, top + i * 23, { fill: c.ink })).join('')
      + s.text(s.artist, 'system', 15, 122, top + lines.length * 23, { room: 230, fill: c.soft })
      + (s.playing ? '' : s.text(s.status, 'system', 12, 122, top + lines.length * 23 + 18, { room: 230, fill: c.soft }))
      + s.logo(334, 14, 24, c.ink);
  },
};
