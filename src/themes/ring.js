import { shade } from '../palette.js';
import { n, range } from '../sheet.js';

export default {
  name: 'Watch ring', group: 'Simple', size: [260, 260],
  about: 'Sixty marks around a clock, lit one at a time.',
  draw(s) {
    const { c } = s, lines = s.wrap(s.title, 'bold', 16, 148, 2), top = lines.length > 1 ? 71 : 81;
    const marks = range(60, (i) => `<path d="M130 ${i % 5 ? 21 : 17}V32" transform="rotate(${i * 6 + 3} 130 130)" stroke-width="${i % 5 ? 3 : 4}" ${s.when((i + 0.5) / 60, `stroke:${c.ink};stroke-opacity:.2`, `stroke:${c.accent};stroke-opacity:1`)}/>`);
    const light = s.mode === 'light', dial = s.bare ? '' : `<clipPath id="case"><rect x="1" y="1" width="258" height="258" rx="57.500"/></clipPath><radialGradient id="halo"><stop offset=".25" stop-color="${c.accent}" stop-opacity="${light ? 0.2 : 0.34}"/><stop offset="1" stop-color="${c.accent}" stop-opacity="0"/></radialGradient><radialGradient id="face"><stop stop-color="${c.body}"/><stop offset=".8" stop-color="${c.body}"/><stop offset="1" stop-color="${shade(c.body, light ? -0.05 : 0.05)}"/></radialGradient>`
      + `<g clip-path="url(#case)"><g transform="translate(130 130)">${s.resting ? '' : `<circle r="172" fill="url(#halo)" ${s.pulse((level) => `opacity:${n(0.45 + 0.55 * level)}`, { beats: 2 })}/>`}<circle r="92" fill="url(#face)"/><circle r="91.500" fill="none" stroke="${light ? '#000' : '#fff'}" stroke-opacity=".09"/></g></g>`;
    return s.body({ round: 58 }) + dial + `<g stroke-linecap="round">${marks}</g>`
      + lines.map((line, i) => s.text(line, 'bold', 16, 130, top + i * 19, { anchor: 'middle' })).join('')
      + (s.playing ? s.clock('thin', 54, 130, 149, { fill: c.ink, anchor: 'middle' }) : s.text(s.shown ? s.brief : 'Quiet', 'thin', s.brief.length > 8 ? 26 : 38, 130, 143, { room: 170, anchor: 'middle' }))
      + s.text(s.artist, 'medium', 14, 130, 174, { room: 142, fill: c.soft, anchor: 'middle' })
      + s.logo(118, 191, 24, c.ink);
  },
};
