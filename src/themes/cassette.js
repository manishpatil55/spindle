import { lit, slice } from '../hifi.js';
import { mix, shade } from '../palette.js';
import { n, range } from '../sheet.js';

const LEFT = 120, RIGHT = 280, Y = 130, EMPTY = 34, FULL = 92; // the hubs, and a spool without and with all the tape
const ROLLER = [[27, 225], [373, 225]], SMALL = 8;
/** Radius of a spool holding this share of the tape. The tape's area is what adds up. */
const pack = (share) => Math.sqrt(EMPTY ** 2 + (FULL ** 2 - EMPTY ** 2) * Math.min(Math.max(share, 0), 1));
const degrees = (radians) => (radians * 180) / Math.PI;
/** Which way the tape leaves the left roller to just touch a spool of this radius. */
const leave = (radius) => -degrees(Math.atan2(ROLLER[0][1] - Y, LEFT - ROLLER[0][0])) - degrees(Math.asin(Math.min((radius + SMALL) / Math.hypot(LEFT - ROLLER[0][0], ROLLER[0][1] - Y), 1)));

export default {
  name: 'Mixtape', group: 'Hi-fi', size: [400, 252],
  about: 'The tape winds from one spool to the other, and a fuller spool turns slower. You can see it through the shell.',
  draw(s) {
    const { c } = s, light = s.mode === 'light', ink = '#23263a', shell = s.bare ? shade(c.pop, light ? 0.2 : -0.3) : c.body, low = shade(shell, light ? -0.2 : -0.1), high = shade(shell, light ? -0.05 : 0.07);
    const tape = '#3b2820', edge = '#6a4a3a', ribbon = light ? '#5d4335' : '#8f6c58', wound = s.id('wound'), glass = s.id('glass'), white = s.id('white');
    // The wound tape shines in a cross that stays still, like the light on a record.
    const cross = [[-34, 30], [-34, 18], [-34, 8], [146, 30], [146, 18], [146, 8], [64, 14], [244, 14]].map(([angle, wide]) => `<path transform="rotate(${angle})" d="${slice(wide, 20, FULL - 1)}"/>`).join('');
    const spool = (x, share) => `<g transform="translate(${x} ${Y})"><g ${s.along((played) => `transform:scale(${n(pack(share(played)) / FULL, 4)})`, 8)}><circle r="${FULL}" fill="url(#${wound})"/><circle r="${FULL - 0.6}" fill="none" stroke="${edge}" stroke-width="1.400"/></g></g>`;
    const shine = (x, share) => `<g transform="translate(${x} ${Y})"><g ${s.along((played) => `transform:scale(${n(pack(share(played)) / FULL, 4)})`, 8)} fill="#fff" fill-opacity=".045">${cross}</g></g>`;
    const hub = (x, share) => `<g transform="translate(${x} ${Y})"><circle r="25" fill="#000" fill-opacity=".3"/><g ${s.spin(4.6 * (pack(share(s.part)) / FULL))}><circle r="23.500" fill="url(#${white})"/><path d="M0 -23.500V-19M20.350 11.750L16.450 9.500M-20.350 11.750L-16.450 9.500" stroke="#9c9ca6" stroke-width="1.600"/><circle r="14" fill="#141217"/>${range(6, (i) => `<path d="M-2.400 -14.500H2.400L1.700 -8H-1.700Z" fill="#f1f1f4" transform="rotate(${i * 60})"/>`)}</g></g>`;
    const all = (part) => part(LEFT, (p) => 1 - p) + part(RIGHT, (p) => p);

    // From the full spool past both rollers to the empty one.
    const lane = (mirror) => `<g transform="${mirror ? 'translate(400 0) scale(-1 1) ' : ''}translate(${ROLLER[0]})"><g ${s.along((p) => `transform:rotate(${n(leave(pack(mirror ? p : 1 - p)), 3)}deg)`, 8)}><path d="M0 -${SMALL}H128" stroke="${ribbon}" stroke-width="1.800"/></g></g>`;
    const roller = ([x, y]) => `<g transform="translate(${x} ${y})"><circle r="${SMALL}" fill="#ecebf0"/><g ${s.spin(1.1)}><path d="M-6 0H6M0 -6V6" stroke="#a9a9b4" stroke-width="1.300"/></g><circle r="2.600" fill="#77777f"/></g>`;
    const inside = `<clipPath id="shell"><rect x="7" y="7" width="386" height="238" rx="9"/></clipPath><g clip-path="url(#shell)"><rect x="7" y="7" width="386" height="238" fill="${high}"/>${all(spool)}${all(shine)}${lane(false)}${lane(true)}<path d="M${ROLLER[0][0]} ${ROLLER[0][1] + SMALL}H${ROLLER[1][0]}" stroke="${ribbon}" stroke-width="1.800"/>${ROLLER.map(roller).join('')}<rect x="7" y="7" width="386" height="238" fill="${shell}" fill-opacity="${light ? 0.36 : 0.2}"/></g>`;

    const screw = ([x, y, turn]) => `<g transform="translate(${x} ${y}) rotate(${turn})"><circle r="5" fill="${low}"/><circle r="3.900" fill="#a6a7af"/><circle r="3.900" cy="-.5" fill="#cfd0d6"/><path d="M-2.400 0H2.400M0 -2.400V2.400" stroke="#55565e" stroke-width="1.100"/></g>`;
    const paper = `<clipPath id="paper"><rect x="24" y="20" width="352" height="158" rx="7"/></clipPath><rect x="25" y="22" width="352" height="158" rx="7" fill="#000" fill-opacity=".25"/><g clip-path="url(#paper)"><rect x="24" y="20" width="352" height="158" fill="#f6f3ea"/><path d="M36 55.500H364M36 84H364" stroke="#b9bfce"/>`
      + `<path d="M24 93H376V167H24Z" fill="${c.pop}"/><path d="M24 167H376V171.500H24Z" fill="${c.second === c.ink ? shade(c.pop, 0.14) : c.second}"/><path d="M24 171.500H376V178H24Z" fill="${shade(c.pop, -0.16)}"/></g>`;
    const pane = `<clipPath id="window"><rect x="82" y="99" width="236" height="62" rx="31"/></clipPath><rect x="81" y="98" width="238" height="64" rx="32" fill="${shade(c.pop, -0.2)}"/><g clip-path="url(#window)"><rect x="82" y="99" width="236" height="62" fill="${mix('#121014', shell, 0.25)}"/>${all(spool)}${all(shine)}`
      + `<path d="M170 157V153M180 157V150M190 157V153M200 157V147M210 157V153M220 157V150M230 157V153" stroke="#fff" stroke-opacity=".5"/>${all(hub)}<rect x="82" y="99" width="236" height="62" fill="url(#${glass})"/><path d="M176 99H204L176 161H148ZM212 99H219L191 161H184Z" fill="#fff" fill-opacity=".07"/><rect x="82.500" y="99.500" width="235" height="61" rx="30.500" fill="none" stroke="#000" stroke-opacity=".45"/></g>`;
    const foot = `<path d="M76 251L91 196H309L324 251Z" fill="${mix(shell, high, 0.5)}"/>${lit(s, '<path d="M76 251L91 196H309L324 251Z"/>', { top: 0.12, foot: 0.12 })}<path d="M91 196.500H309" stroke="#fff" stroke-opacity=".25"/>`
      + [[111, 233], [289, 233]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" fill="${low}"/><path d="M${x - 7.5} ${y + 2}A8 8 0 0 0 ${x + 7.5} ${y + 2}" fill="none" stroke="#fff" stroke-opacity=".25"/>`).join('');

    return `<radialGradient id="${wound}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${FULL}"><stop offset=".2" stop-color="${shade(tape, -0.06)}"/><stop offset=".62" stop-color="${tape}"/><stop offset=".8" stop-color="${shade(tape, -0.035)}"/><stop offset="1" stop-color="${shade(tape, 0.045)}"/></radialGradient>`
      + `<linearGradient id="${glass}" x2="0" y2="1"><stop stop-color="#000" stop-opacity=".45"/><stop offset=".22" stop-color="#000" stop-opacity="0"/><stop offset=".85" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient>`
      + `<radialGradient id="${white}" cx=".4" cy=".32" r=".75"><stop stop-color="#ffffff"/><stop offset=".7" stop-color="#e6e6eb"/><stop offset="1" stop-color="#b9b9c3"/></radialGradient>`
      + (s.bare ? `<rect x=".5" y=".5" width="399" height="251" rx="14" fill="${shell}" stroke="${s.border}"/>` : s.body()) + inside
      + `<rect x="7.500" y="7.500" width="385" height="237" rx="8.500" fill="none" stroke="#000" stroke-opacity=".28"/><path d="M14 1.500H386" stroke="#fff" stroke-opacity=".25" stroke-linecap="round"/>`
      + paper + s.text(s.title, 'hand', 34, 40, 51, { room: 292, fill: ink })
      + s.text(s.artist, 'hand', 25, 40, 80, { room: 324, fill: '#4b4f66' })
      + s.text('A', 'black', 20, 351, 47, { fill: ink })
      + s.logo(43, 118, 24, c.on_pop) + pane + foot
      + s.time('medium', 13, 200, 229, { anchor: 'middle', room: 140 })
      + [[14, 14, 20], [386, 14, 65], [14, 206, 5], [386, 206, 40]].map(screw).join('');
  },
};
