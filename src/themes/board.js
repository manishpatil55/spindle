import { canDraw } from '../text.js';
import { clean, esc, n, range } from '../sheet.js';

const FLAP = '#17171a', LETTERS = 'abcdefghijklmnoprstuvwxyzABCDEFGHIKLMNPRST0123456789', ROWS = 5;

function short(ms) {
  const minutes = Math.max(Math.floor(ms / 60_000), 1);
  return minutes < 60 ? `${minutes}M` : minutes < 1440 ? `${Math.floor(minutes / 60)}H` : `${Math.min(Math.floor(minutes / 1440), 99)}D`;
}

export default {
  name: 'Departures', group: 'Signs', size: [560, 212], lists: true,
  about: 'Your last five songs, or the ones you play most, on a split-flap board.',
  draw(s) {
    const lit = s.on(FLAP), plays = s.plays.slice(0, ROWS), top = s.show === 'top';
    const heading = top ? 'Most played this month' : 'Recently played';
    if (plays.length) s.label = `${heading}: ${plays.map((p) => `${clean(p.title)} by ${clean(p.artist)}`).join('; ')}`;
    s.css('@keyframes flip{0%{transform:translateY(72px)}100%{transform:none}}');
    const rows = plays.map((play, row) => {
      const y = 56 + row * 28, live = !top && !play.playedAt, fill = live ? lit.accent : lit.ink;
      let cells = '', plain = '';
      for (const [words, start, room] of [[top ? String(row + 1) : live ? 'NOW' : short(s.at_ - play.playedAt), 0, 4], [clean(play.title) || 'Untitled', 5, 18], [clean(play.artist) || 'Unknown artist', 24, 16]]) {
        if (!canDraw(words, 'mono')) { plain += s.text(words, 'medium', 15, 23 + start * 13, y + 17, { room: room * 13 - 6, fill }); continue; }
        [...words].slice(0, room).forEach((letter, i) => {
          if (letter === ' ') return;
          const faces = [letter, ...Array.from({ length: 3 }, () => s.dice.pick(LETTERS))];
          s.use('mono', faces);
          cells += `<svg x="${20 + (start + i) * 13}" y="${y}" width="11.5" height="24"><text style="animation:flip .5s steps(3) ${n(row * 0.12 + (start + i) * 0.025)}s backwards">${faces.map((face, k) => `<tspan x="5.75" y="${17 - k * 24}">${esc(face)}</tspan>`).join('')}</text></svg>`;
        });
      }
      return `<g class="mono" font-size="14" fill="${fill}" text-anchor="middle">${cells}</g>${plain}`;
    }).join('');
    return s.body({ round: 12 }) + s.text(heading, 'bold', 15, 20, 33) + s.logo(515, 16, 24)
      + `<pattern id="flaps" x="20" y="56" width="13" height="28" patternUnits="userSpaceOnUse"><rect width="11.5" height="24" rx="2" fill="${FLAP}"/></pattern>`
      + [[0, 4], [5, 18], [24, 16]].map(([start, count]) => `<rect x="${20 + start * 13}" y="56" width="${count * 13}" height="${ROWS * 28}" fill="url(#flaps)"/>`).join('')
      + rows + range(ROWS, (i) => `<path d="M20 ${68 + i * 28}H539" stroke="${s.c.body}" stroke-opacity=".55"/>`);
  },
};
