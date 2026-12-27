import { inks } from '../inks.js';

export default {
  name: 'README, small', group: 'Originals', size: [370, 120],
  about: 'The smaller README card: the same flowing colours, with the time under its bars.',
  draw(s) {
    const { words, bars } = inks(s, 120, 196);
    return s.body({ round: 16 })
      + s.cover(16, 16, 88)
      + words('strong', 19, 34, s.title, 15) + words('system', 15, 55, s.artist, 12)
      + s.logo(330, 16, 24)
      + (s.resting ? '' : bars(120, 87, { count: 47, step: 5.02, width: 3, low: 6, high: 22 }))
      + (s.playing
        ? s.clock('system', 11.5, 120, 104) + s.text(s.total, 'system', 11.5, 354, 104, { fill: s.c.soft, anchor: 'end' })
        : s.text(s.status, 'system', s.resting ? 13 : 11.5, 120, s.resting ? 84 : 104, { room: 234, fill: s.c.soft }));
  },
};
