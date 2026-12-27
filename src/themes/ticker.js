import { n } from '../sheet.js';

const DOT = 5;

export default {
  name: 'LED sign', group: 'Signs', size: [562, 92],
  about: 'The sign over a shop door. The bottom row fills up with the song.',
  draw(s) {
    const lit = s.on('#0b0b0c'), size = DOT * 8, sign = [s.title, s.artist], gap = DOT * 10;
    const wide = (words) => Math.ceil(s.wide(words, 'arcade', size) / DOT) * DOT, first = wide(sign[0]), whole = first + gap + wide(sign[1]) + gap * 2;
    const once = (x) => s.text(sign[0], 'arcade', size, x, 60, { fill: lit.accent }) + s.text(sign[1], 'arcade', size, x + first + gap, 60, { fill: lit.ink });
    const copies = Math.ceil(500 / whole) + 1, steps = whole / DOT;
    // A sign moves by whole dots, so the letters step from dot to dot instead of gliding.
    const run = s.frames(`100%{transform:translateX(${-whole}px)}`);
    const moving = `<g style="animation:${run} ${n(steps / 24)}s steps(${steps}) infinite">${Array.from({ length: copies }, (_, i) => once(20 + i * whole)).join('')}</g>`;
    const bar = `<g transform="translate(10 0)"><rect y="75" width="500" height="5" fill="${lit.accent}" ${s.along((share) => `transform:scaleX(${n(share, 4)})`)}/></g>`;
    return `<pattern id="dots" x="10" y="10" width="${DOT}" height="${DOT}" patternUnits="userSpaceOnUse"><circle cx="2.500" cy="2.500" r="2.050" fill="#fff"/></pattern><mask id="led"><rect x="10" y="10" width="500" height="70" fill="url(#dots)"/></mask>`
      + `<rect x=".5" y=".5" width="561" height="91" rx="7" fill="#0b0b0c" stroke="${s.border === s.c.body ? '#2b2b2e' : s.border}"/><rect x="10" y="10" width="500" height="70" fill="url(#dots)" fill-opacity=".075"/>`
      + `<clipPath id="pane"><rect x="10" y="10" width="500" height="70"/></clipPath><g clip-path="url(#pane)"><g opacity=".2">${moving}${bar}</g></g><g mask="url(#led)">${moving}${bar}</g>` // the light of the dots spills into the gaps between them
      + `<linearGradient id="glare" x2=".5" y2="1"><stop stop-color="#fff" stop-opacity=".13"/><stop offset=".45" stop-color="#fff" stop-opacity=".03"/><stop offset=".46" stop-color="#fff" stop-opacity="0"/></linearGradient><rect x="10" y="10" width="500" height="70" fill="url(#glare)"/><path d="M8 82H512" stroke="#fff" stroke-opacity=".08"/>`
      + s.logo(524, 34, 24, '#fff');
  },
};
