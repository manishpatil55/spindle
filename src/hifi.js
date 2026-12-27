// What the record themes share: vinyl as it looks under a lamp, and the metal around it.
import { n, range } from './sheet.js';

const turn = (degrees, radius) => { const a = (degrees * Math.PI) / 180; return `${n(radius * Math.cos(a))} ${n(radius * Math.sin(a))}`; };

/** A slice of a ring around 0,0, `wide` degrees across and centred on the x axis. */
export const slice = (wide, inner, outer) => `M${turn(-wide / 2, inner)}L${turn(-wide / 2, outer)}A${outer} ${outer} 0 0 1 ${turn(wide / 2, outer)}L${turn(wide / 2, inner)}A${inner} ${inner} 0 0 0 ${turn(-wide / 2, inner)}Z`;

/**
 * The light on a record lies across the grooves, so it stays where it is while the record turns.
 * No pressing is quite flat: once a turn the light sways a little. `angles` is where it falls.
 */
export function sheen(s, inner, outer, angles, { seconds = 1.8, strength = 1 } = {}) {
  const sway = s.playing ? s.loop('0%,100%{transform:rotate(-1.300deg)}30%{transform:rotate(1.100deg)}62%{transform:rotate(-.400deg)}80%{transform:rotate(.900deg)}', seconds) : '';
  // Many thin layers, widest first, make an edge that fades. SVG has no gradient that goes around.
  const light = range(9, (i) => `<path d="${slice(4 + i * i * 0.62, inner, outer)}"/>`);
  return `<g ${sway} fill="#fff">${angles.map(([angle, share]) => `<g transform="rotate(${angle})" fill-opacity="${n(0.034 * share * strength, 3)}">${light}</g>`).join('')}</g>`;
}

/** The black of a record: fine grooves up to a smooth rim. */
export function vinyl(s, radius, hole) {
  const fine = s.id('fine'), depth = s.id('depth');
  return `<radialGradient id="${fine}" gradientUnits="userSpaceOnUse" r="2.300" cx="0" cy="0" spreadMethod="repeat"><stop stop-color="#fff" stop-opacity=".085"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".085"/></radialGradient>`
    + `<radialGradient id="${depth}" gradientUnits="userSpaceOnUse" r="${radius}" cx="0" cy="0"><stop offset="${n(hole / radius)}" stop-color="#1d1c20"/><stop offset=".7" stop-color="#121114"/><stop offset=".965" stop-color="#0c0b0e"/><stop offset=".985" stop-color="#2b2a2f"/><stop offset="1" stop-color="#08080a"/></radialGradient>`
    + `<circle r="${radius}" fill="url(#${depth})"/><circle r="${n(radius * 0.955)}" fill="url(#${fine})"/>`;
}

/** A gradient that makes a flat shape look like turned metal. `across` runs over it, as x1 y1 x2 y2. */
export function metal(s, [x1, y1, x2, y2] = [0, 0, 0, 1], tone = ['#6d6e76', '#f4f4f7', '#b9bac1', '#54555c']) {
  const id = s.id('metal');
  return [`<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${tone.map((colour, i) => `<stop offset="${[0, 0.28, 0.6, 1][i]}" stop-color="${colour}"/>`).join('')}</linearGradient>`, `url(#${id})`];
}

/** Light from above on anything flat: a pale top edge and a darker foot, over the colour that is there. */
export function lit(s, shape, { top = 0.1, foot = 0.16 } = {}) {
  const id = s.id('lit');
  return `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="#fff" stop-opacity="${top}"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${foot}"/></linearGradient>${shape.replace('/>', ` fill="url(#${id})"/>`)}`;
}
