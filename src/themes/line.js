import { n } from '../sheet.js';

export default {
  name: 'Hairline', group: 'Simple', size: [480, 72],
  about: 'A title and a thin line. Nothing else.',
  draw(s) {
    const { c } = s, time = s.playing ? s.clockWidth('medium', 13) : s.wide(s.brief, 'medium', 13), room = 480 - 40 - 48 - time;
    const title = Math.min(s.wide(s.title, 'bold', 16), room * 0.62), rest = room - title - 10;
    return s.body({ round: 8 })
      + s.text(s.title, 'bold', 16, 20, 33, { room: room * 0.62 })
      + s.text(s.artist, 'medium', 16, 20 + title + 10, 33, { room: rest, fill: c.soft })
      + (s.playing ? s.clock('medium', 13, 424, 32, { anchor: 'end' }) : s.text(s.brief, 'medium', 13, 424, 32, { fill: c.soft, anchor: 'end' }))
      + s.logo(436, 13, 24, c.ink)
      + (s.resting ? '' : `<rect x="20" y="50" width="440" height="1" fill="${c.ink}" fill-opacity=".22"/>`
      + `<g transform="translate(20 0)"><rect y="49.5" width="440" height="2" fill="${c.accent}" ${s.along((share) => `transform:scaleX(${n(share, 4)})`)}/></g>`);
  },
};
