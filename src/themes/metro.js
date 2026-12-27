import { n, stamp } from '../sheet.js';

const STOPS = [[34, 128], [176, 128], [214, 90], [354, 90], [392, 128], [526, 128]];
const LEGS = STOPS.slice(1).map(([x, y], i) => Math.hypot(x - STOPS[i][0], y - STOPS[i][1])), ALL = LEGS.reduce((a, b) => a + b, 0);
const BENDS = LEGS.slice(0, -1).reduce((list, leg) => [...list, (list.at(-1) || 0) + leg / ALL], []);

/** The place on the line after this share of the trip. */
function spot(share) {
  let gone = Math.min(Math.max(share, 0), 1) * ALL, i = 0;
  while (i < LEGS.length - 1 && gone > LEGS[i]) gone -= LEGS[i++];
  const [[a, b], [c, d]] = [STOPS[i], STOPS[i + 1]], part = gone / LEGS[i];
  return [a + (c - a) * part, b + (d - b) * part];
}

export default {
  name: 'Metro line', group: 'Signs', size: [560, 176],
  about: 'A stop for every minute. The train is always where the song is.',
  draw(s) {
    const { c } = s, length = s.length || 240, step = [15, 30, 60, 120, 300, 600, 1200, 1800].find((by) => length / by <= 7.5) || 3600, line = `M${STOPS.map((p) => p.join(' ')).join('L')}`;
    const times = Array.from({ length: Math.ceil(length / step) }, (_, i) => i * step).filter((t) => length - t > step * 0.35 || !t);
    const stops = [...times, length].map((time, i, all) => {
      const share = time / length, [x, y] = spot(share), end = !i || i === all.length - 1;
      return `<circle cx="${n(x)}" cy="${n(y)}" r="${end ? 8.5 : 6}" stroke-width="3.500" fill="${c.body}" ${s.when(share, `stroke:${c.soft}`, `stroke:${c.accent}`)}/>${s.length ? s.text(stamp(time), 'bold', 12, x, y + 27, { fill: end ? c.ink : c.soft, anchor: 'middle' }) : ''}`;
    }).join('');
    const train = s.along((share) => { const [x, y] = spot(share); return `transform:translate(${n(x)}px,${n(y)}px)`; }, BENDS);
    return s.body({ round: 10 })
      + s.logo(24, 24, 28, c.ink)
      + s.text(s.title, 'bold', 21, 66, 37, { room: 380 }) + s.text(s.artist, 'medium', 14, 66, 56, { room: 380, fill: c.soft })
      + (s.playing ? s.clock('bold', 17, 540, 37, { fill: c.ink, anchor: 'end' }) : s.text(s.brief, 'medium', 14, 540, 37, { fill: c.soft, anchor: 'end', room: 84 }))
      + `<path d="${line}" fill="none" stroke="${c.ink}" stroke-opacity=".2" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>`
      + s.trace(line, `stroke="${c.accent}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`) + stops
      + `<g ${train}><circle r="9" fill="${c.ink}" ${s.playing ? s.loop('0%{transform:scale(1);opacity:.5}100%{transform:scale(2.4);opacity:0}', s.beat * 2, { ease: 'ease-out' }) : 'opacity="0"'}/><circle r="9" fill="${c.ink}"/><circle r="4" fill="${c.body}"/></g>`;
  },
};
