import { shade } from '../palette.js';
import { n, range } from '../sheet.js';

export default {
  name: 'Zürich', group: 'Simple', size: [360, 360],
  about: 'A poster on a strict grid. Its bars drop into place across the song.',
  draw(s) {
    const { c } = s, paper = s.bare ? c.pop : c.pop, ink = c.on_pop, widths = [3, 6, 10, 15, 21, 28, 36, 45], gap = 9.4;
    let x = 100;
    const bars = widths.map((wide, i) => {
      const at = x, from = i / widths.length;
      x += wide + gap;
      const drop = (share) => Math.min(Math.max((share - from) * widths.length, 0), 1);
      return `<g transform="translate(${n(at)} 100)"><rect width="${wide}" height="124" fill="${ink}" ${s.along((share) => `transform:scaleY(${n(Math.max(drop(share), 0.012), 4)})`, [from, from + 1 / widths.length])}/></g>`;
    }).join('');
    const { size, lines } = s.fit(s.title, 'bold', 212, [21, 18, 15], 3);
    return `<rect x=".5" y=".5" width="359" height="359" fill="${paper}" stroke="${s.border === s.c.body || s.bare ? paper : s.border}"/>`
      + s.logo(24, 24, 24, ink)
      + lines.map((line, i) => s.text(line, 'bold', size, 100, 24 + size * 0.76 + i * size * 1.08, { fill: ink })).join('')
      + bars
      + s.text(s.artist, 'bold', 16, 100, 249, { room: 236, fill: ink })
      + (s.playing ? s.clock('black', 92, 95, 335, { fill: ink }) : s.text(s.shown ? s.brief : 'Silence', 'black', 34, 98, 330, { room: 240, fill: ink }))
      + s.text(s.total, 'bold', 15, 24, 335, { fill: ink });
  },
};
