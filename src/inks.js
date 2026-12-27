// Words and bars in the colours of the cover, flowing through them, as on the first versions of these widgets.
import { hues, mix } from './palette.js';
import { n, range } from './sheet.js';

/**
 * Gives {words, bars}.
 * words(font, size, y, words, seconds)   a line in two colours of the cover that slide along it
 * bars(x, bottom, options)               an equaliser; four colours run through it, and it lights up as the song plays
 */
export function inks(s, x, wide, anchor = 'start') {
  const on = s.chosen || s.c.body, four = hues(s.art, on, 4), [one, other] = hues(s.art, on, 2, 4.5), at = anchor === 'middle' ? x + wide / 2 : x;
  const since = (seconds) => -((s.at_ / 1000) % seconds); // a fresh drawing carries on where the last one was
  return {
    words(font, size, y, words, seconds) {
      const look = { room: wide, anchor }, long = s.wide(words, font, size) > wide;
      const slope = s.id('slope'), stops = [one, other, one, other, one].map((colour, i) => `<stop offset="${i / 4}" stop-color="${mix(colour, s.c.ink, 0.12)}"/>`).join('');
      const paint = `<linearGradient id="${slope}" gradientUnits="userSpaceOnUse" x1="${x}" x2="${x + wide * 2}" y1="${y - size}" y2="${y + size}">${stops}</linearGradient>`;
      if (long) return paint + s.text(words, font, size, at, y, { ...look, fill: `url(#${slope})` });
      // Colours that move behind a cut-out of the words. A gradient itself cannot move everywhere.
      const cut = s.id('cut'), box = `x="${x}" y="${n(y - size * 1.2)}" height="${n(size * 1.8)}"`;
      return `${paint}<mask id="${cut}" maskUnits="userSpaceOnUse" ${box} width="${wide}">${s.text(words, font, size, at, y, { ...look, fill: '#fff' })}</mask>`
        + `<g mask="url(#${cut})"><rect ${box} width="${wide * 2}" fill="url(#${slope})" ${s.loop(`100%{transform:translateX(${-wide}px)}`, seconds, { ease: 'linear', delay: since(seconds) })}/></g>`;
    },
    bars(left, bottom, { count, step, width, low, high }) {
      const run = [...four, four[0]].map((colour, i) => `${i * 25}%{fill:${colour}}`).join(''), kinds = Math.min(count, 32), turn = 15;
      const moves = Array.from({ length: kinds }, (_, i) => s.pulse((level) => `transform:scaleY(${n(0.16 + 0.84 * level)})`, { band: Math.floor((i / kinds) * 16), rest: s.shown ? 0.55 : 0 }));
      return `<g class="bars">${range(count, (i) => {
        const tall = s.dice.between(low, high), share = i / count, now = [...four, four[0]][Math.floor(share * 4)];
        return `<g ${s.when((i + 0.5) / count, 'opacity:.26', 'opacity:1')}><g ${s.loop(run, turn, { ease: 'linear', delay: since(turn) - share * turn, base: `fill:${now}` })}><rect x="${n(left + i * step)}" y="${n(bottom - tall)}" width="${width}" height="${n(tall)}" rx="${width / 2}" ${moves[Math.floor(share * kinds)]}/></g></g>`;
      })}</g>`;
    },
  };
}
