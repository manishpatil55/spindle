import { lit } from '../hifi.js';
import { inks } from '../inks.js';

export default {
  name: 'README', group: 'Originals', size: [480, 132],
  about: 'The first widget of this project. Two colours of the cover flow through the words, and four through the sixty-one bars.',
  draw(s) {
    const { words, bars } = inks(s, 136, 284, 'middle');
    return s.body({ round: 16 }) + (s.bare ? '' : lit(s, '<rect x="1" y="1" width="478" height="130" rx="15.500"/>', { top: 0.05, foot: 0.12 }))
      + s.cover(16, 16, 100)
      + words('strong', 25, 47, s.title, 15) + words('system', 19, 74, s.artist, 12)
      + s.logo(438, 16, 26)
      + (s.resting ? s.text(s.status, 'system', 14, 278, 106, { room: 280, fill: s.c.soft, anchor: 'middle' }) : bars(134, 116, { count: 61, step: 5.42, width: 3, low: 8, high: 26 }));
  },
};
