import { mix, scheme } from '../palette.js';
import { n, range } from '../sheet.js';

const LOW = 104, HIGH = 16; // where the water stands when the song starts and when it ends

export default {
  name: 'Tide', group: 'Simple', size: [360, 120],
  about: 'The tide comes in with the song: low water at the first note, high water at the last. Its waves swell with the bass.',
  draw(s) {
    const c = scheme(s.art, s.mode, s.chosen), box = 'x=".5" y=".5" width="359" height="119" rx="20"', deep = c.far === c.near ? mix(c.base, c.near, 0.5) : c.far;
    const level = (share) => `transform:translateY(${n(LOW + (HIGH - LOW) * share)}px)`, stand = s.playing && !s.length ? `style="${level(0.45)}"` : s.resting ? `style="${level(0.06)}"` : s.along(level);
    // Every wave is one length longer than the card and moves on by exactly that length.
    const wave = (long, tall, y, seconds, look, foam = '') => {
      const crest = `M${-long} ${y}${range(Math.ceil(360 / long) + 2, () => `q${long / 4} ${-tall} ${long / 2} 0t${long / 2} 0`)}`;
      return `<g ${s.loop(`100%{transform:translateX(${long}px)}`, seconds, { ease: 'linear', delay: -((s.at_ / 1000) % seconds) })}><path d="${crest}V150H${-long}Z" ${look}/>${foam && `<path d="${crest}" fill="none" ${foam}/>`}</g>`;
    };
    const swell = (band, by, art) => `<g ${s.pulse((v) => `transform:translateY(${n(by * (0.5 - v))}px)`, { band, beats: 2, rest: 0.5 })}>${art}</g>`;
    const sea = `<clipPath id="card"><rect ${box}/></clipPath><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${c.base}"/><stop offset="1" stop-color="${mix(c.base, c.near, 0.35)}"/></linearGradient><linearGradient id="deep" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="110"><stop stop-color="${c.near}"/><stop offset="1" stop-color="${mix(c.near, c.base, 0.6)}"/></linearGradient>`
      + `<g clip-path="url(#card)"><rect ${box} fill="url(#sky)"/><g ${stand}>${swell('mid', 5, wave(180, 13, -7, 13, `fill="${mix(c.base, deep, 0.75)}"`))}${swell('bass', 8, wave(120, 11, 0, 7, 'fill="url(#deep)"', `stroke="${c.line}" stroke-opacity=".32" stroke-width="1.200"`))}</g></g>`;
    return (s.bare ? '' : sea) + `<rect ${box} fill="none" stroke="${s.edge || 'none'}"/>`
      + s.cover(16, 16, 88)
      + s.text(s.title, 'strong', 18, 122, 45, { room: 186, fill: c.ink }) + s.text(s.artist, 'system', 14.5, 122, 67, { room: 186, fill: c.soft })
      + s.time('system', 12.5, 122, 94, { room: 222, fill: c.soft })
      + s.logo(320, 16, 24, c.ink);
  },
};
