import { glow } from '../glow.js';
import { n, range } from '../sheet.js';

const COUNT = 40, STEP = 6.16, TURN = 1.8, LATER = 0.1; // a ripple of eighteen bars, one tenth of a second from bar to bar

export default {
  name: 'Wave', group: 'Originals', size: [360, 100],
  about: 'A ripple runs through forty thin bars. The ones the song has reached light up, and the whole wave swells with the sound.',
  draw(s) {
    const { c, art } = glow(s, { round: 18, left: 0.6, all: 0.24 }), since = (s.at_ / 1000) % TURN;
    const ripple = (i) => s.loop('0%,100%{transform:scaleY(.22)}50%{transform:scaleY(1)}', TURN, { delay: i * LATER - COUNT * LATER - since });
    const wave = range(COUNT, (i) => `<g ${s.when((i + 0.5) / COUNT, `fill:${c.ink};fill-opacity:.22`, `fill:${c.line};fill-opacity:1`)}><rect x="${n(104 + i * STEP)}" y="-30" width="3" height="30" rx="1.500" ${ripple(i)}/></g>`);
    return art + s.cover(12, 12, 76)
      + s.text(s.title, 'strong', 15.5, 104, 29, { room: 204, fill: c.ink }) + s.text(s.artist, 'system', 13, 104, 47, { room: 204, fill: c.soft })
      + s.logo(322, 14, 24, c.ink)
      + (s.resting ? s.text(s.status, 'system', 12.5, 104, 80, { room: 240, fill: c.soft })
        : `<g transform="translate(0 87)"><g ${s.pulse((level) => `transform:scaleY(${n(0.55 + 0.45 * level)})`, { band: 'level', beats: 2, rest: 0.6 })}><g class="bars">${wave}</g></g></g>`);
  },
};
