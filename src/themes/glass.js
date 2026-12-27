import { glow } from '../glow.js';
import { n } from '../sheet.js';

export default {
  name: 'Glass', group: 'Apple style', size: [400, 172],
  about: 'The lock-screen player as one thick sheet of glass. The light of the cover drifts through it and catches on its edge.',
  draw(s) {
    const { c, art } = glow(s, { round: 34, left: 0.3, below: 0.35, all: 0.2, rim: false }), light = s.mode === 'light', white = (at, share) => `<stop offset="${at}" stop-color="#fff" stop-opacity="${share}"/>`;
    // Thick glass bends light at its edge: a bright line where the light comes in and where it goes out, and a paler band inside it.
    const box = (gap) => `x="${gap}" y="${gap}" width="${400 - gap * 2}" height="${172 - gap * 2}" rx="${34 - gap}"`;
    const edge = `<linearGradient id="edge" x1=".08" x2=".92" y2="1">${white(0, light ? 1 : 0.95)}${white(0.2, light ? 0.6 : 0.28)}${white(0.5, light ? 0.2 : 0.05)}${white(0.8, light ? 0.5 : 0.2)}${white(1, light ? 1 : 0.75)}</linearGradient>`
      + `<linearGradient id="band" x1=".1" x2=".9" y2="1">${white(0, light ? 0.5 : 0.2)}${white(0.3, 0.03)}${white(0.7, 0.02)}${white(1, light ? 0.45 : 0.15)}</linearGradient><linearGradient id="gloss" x2="0" y2="1">${white(0, light ? 0.42 : 0.17)}${white(0.42, light ? 0.1 : 0.03)}${white(0.43, 0)}</linearGradient>`
      + `<rect ${box(1)} fill="url(#gloss)"/><rect ${box(5)} fill="none" stroke="url(#band)" stroke-width="8"/><rect ${box(9.5)} fill="none" stroke="url(#band)" stroke-width="1"/><rect ${box(0.75)} fill="none" stroke="${s.edge || 'url(#edge)'}" stroke-width="1.500"/>`;
    const track = 'x="28" y="112" width="344" height="8" rx="4"';
    return art + (s.bare ? '' : edge)
      + s.cover(28, 26, 68, 8)
      + s.text(s.title, 'strong', 19, 112, 55, { room: 218, fill: c.ink }) + s.text(s.artist, 'system', 15.5, 112, 78, { room: 250, fill: c.soft })
      + s.logo(346, 28, 26, c.ink)
      + (s.resting ? '' : `<rect ${track} fill="${c.ink}" fill-opacity=".22"/><clipPath id="track"><rect ${track}/></clipPath>`
      + `<g clip-path="url(#track)">${s.playing && !s.length ? `<rect ${track} fill="${c.ink}"/>` : `<rect x="-316" y="112" width="344" height="8" fill="${c.ink}" ${s.along((share) => `transform:translateX(${n(344 * share)}px)`)}/>`}</g>`)
      + (s.playing
        ? s.clock('system', 12.5, 28, 142, { fill: c.soft }) + s.text(s.total, 'system', 12.5, 372, 142, { fill: c.soft, anchor: 'end' })
        : s.text(s.status, 'system', 12.5, 28, 142, { room: 300, fill: c.soft }));
  },
};
