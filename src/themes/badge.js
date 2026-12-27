import { n } from '../sheet.js';

export default {
  name: 'Badge', group: 'Simple', size: [340, 48],
  about: 'One line, as wide as the names.',
  draw(s) {
    const x = s.playing ? 68 : 48, size = 14;
    const title = Math.min(s.wide(s.title, 'bold', size), 220), artist = Math.min(s.wide(s.artist, 'medium', size), 170);
    const after = x + title + 8, last = after + artist + 14;
    s.w = Math.ceil(s.brief ? last + s.wide(s.brief, 'medium', size) : after + artist) + 18;
    return s.body({ round: 12 })
      + s.logo(12, 12, 24)
      + (s.playing ? s.bars(48, 30, { count: 3, step: 4.5, width: 2.8, low: 9, high: 13, off: s.c.accent, dim: 1 }) : '')
      + s.text(s.title, 'bold', size, x, 29, { room: 220 })
      + s.text(s.artist, 'medium', size, after, 29, { room: 170, fill: s.c.soft })
      + s.text(s.brief, 'medium', size, last, 29, { fill: s.c.accent })
      + (s.length && !s.resting ? `<g transform="translate(12 0)"><rect y="43" width="${s.w - 24}" height="2" rx="1" fill="${s.c.accent}" ${s.along((share) => `transform:scaleX(${n(share, 4)})`)}/></g>` : '');
  },
};
