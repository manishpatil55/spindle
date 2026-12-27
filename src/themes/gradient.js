import { scheme, slope } from '../palette.js';
import { n } from '../sheet.js';

export default {
  name: 'Gradient', group: 'Originals', size: [380, 120],
  about: 'The two main colours of the cover, one running into the other at a slope that slowly turns, and a thin line for the song.',
  draw(s) {
    const c = scheme(s.art, s.mode, s.chosen), box = 'x=".5" y=".5" width="379" height="119" rx="20"', light = s.mode === 'light';
    const colours = slope(s.art, s.mode, s.chosen).map((colour, i, all) => `<stop offset="${n(i / (all.length - 1), 3)}" stop-color="${colour}"/>`).join('');
    const ground = `<clipPath id="card"><rect ${box}/></clipPath><linearGradient id="slope" gradientUnits="userSpaceOnUse" x1="-150" y1="-70" x2="150" y2="70">${colours}</linearGradient>`
      + `<linearGradient id="gloss" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="${light ? 0.35 : 0.12}"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>`
      + `<g clip-path="url(#card)"><g transform="translate(190 60)"><rect x="-230" y="-230" width="460" height="460" fill="url(#slope)" ${s.loop('0%{transform:rotate(-34deg)}100%{transform:rotate(40deg)}', 14, { back: true, delay: -((s.at_ / 1000) % 28) })}/></g></g><rect ${box} fill="url(#gloss)"/>`;
    return (s.bare ? '' : ground) + `<rect ${box} fill="none" stroke="${s.edge || 'none'}"/>`
      + s.cover(16, 16, 88)
      + s.text(s.title, 'strong', 18, 122, 42, { room: 196, fill: c.ink }) + s.text(s.artist, 'system', 14.5, 122, 64, { room: 196, fill: c.soft })
      + s.logo(340, 16, 24, c.ink)
      + (s.resting ? s.text(s.status, 'system', 13, 122, 91, { room: 240, fill: c.soft })
        : `<rect x="122" y="84" width="242" height="4" rx="2" fill="${c.ink}" fill-opacity=".25"/><clipPath id="line"><rect x="122" y="84" width="242" height="4" rx="2"/></clipPath><g clip-path="url(#line)">${s.playing && !s.length ? `<rect x="122" y="84" width="242" height="4" fill="${c.ink}"/>` : `<g transform="translate(-120 0)"><rect y="84" width="242" height="4" rx="2" fill="${c.ink}" ${s.along((share) => `transform:translateX(${n(242 * share)}px)`)}/></g>`}</g>`);
  },
};
