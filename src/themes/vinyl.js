import { lit, metal, sheen, vinyl } from '../hifi.js';
import { mix, shade } from '../palette.js';
import { n, range } from '../sheet.js';

const X = 130, Y = 110, PIVOT = [250, 42]; // the middle of the record, and where the arm turns
const ARM = 132, REACH = Math.hypot(PIVOT[0] - X, PIVOT[1] - Y), OUTER = 87, INNER = 43, PARKED = 115;
/** As many whole words as fit on the label. */
const short = (words, most) => (words.length <= most ? words : (words.slice(0, most + 1).replace(/[\s([{&,-]+\S*$/u, '') || words).slice(0, most).toWellFormed());
const degrees = (radians) => (radians * 180) / Math.PI;
/** How far the arm turns to put the needle this far from the centre of the record. */
const swing = (radius) => degrees(Math.atan2(Y - PIVOT[1], X - PIVOT[0])) - degrees(Math.acos((REACH ** 2 + ARM ** 2 - radius ** 2) / (2 * REACH * ARM)));

export default {
  name: 'Turntable', group: 'Hi-fi', size: [540, 220],
  about: 'The needle crosses the record in exactly the length of the song, lighting the grooves it has played.',
  draw(s) {
    const { c, dice } = s, glow = s.on('#141316').accent, low = shade(c.body, -0.08), lifted = !s.playing, light = s.mode === 'light';
    const place = s.resting ? `transform="rotate(${n(swing(PARKED))})"` : s.along((share) => `transform:rotate(${n(swing(OUTER + (INNER - OUTER) * share), 3)}deg)`, 8);
    // No hole is quite in the middle: the arm rides out and in once a turn.
    const ride = s.playing ? s.loop('0%,100%{transform:rotate(-.160deg)}50%{transform:rotate(.160deg)}', 1.8) : '';

    // Loud passages are cut wider than quiet ones, so every song has a record of its own.
    const grooves = range(23, (i) => {
      const wide = 0.55 + 1.05 * dice.roll() ** 1.4;
      return `<circle r="${n(OUTER - ((OUTER - INNER) * i) / 22)}" stroke-width="${n(wide)}" ${s.when(i / 22, 'stroke:#fff;stroke-opacity:.1', `stroke:${glow};stroke-opacity:.82`, 2)}/>`;
    });

    const paper = s.id('paper'), title = short(s.title, 24), artist = short(s.artist, 26), print = (words) => words.replace(/[&<>]/g, (l) => `&#${l.charCodeAt(0)};`);
    const small = s.playing || s.length ? s.total : '';
    s.use('narrow', title + artist);
    const label = `<radialGradient id="${paper}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="36"><stop offset=".5" stop-color="${shade(c.pop, 0.03)}"/><stop offset=".95" stop-color="${c.pop}"/><stop offset="1" stop-color="${shade(c.pop, -0.12)}"/></radialGradient>`
      + `<circle r="36" fill="url(#${paper})"/><path id="over" fill="none" d="M-26 0A26 26 0 0 1 26 0"/><path id="under" fill="none" d="M-32 0A32 32 0 0 0 32 0"/>`
      + `<g fill="${c.on_pop}"><text class="narrow" font-size="8" text-anchor="middle"><textPath href="#over" startOffset="50%">${print(title)}</textPath></text>`
      + `<text class="narrow" font-size="6.500" text-anchor="middle" fill-opacity=".8"><textPath href="#under" startOffset="50%">${print(artist)}</textPath></text></g>`
      + `<circle r="19.500" fill="none" stroke="${c.on_pop}" stroke-opacity=".35" stroke-width=".7"/><path d="M-19 0H-5M5 0H19" stroke="${c.on_pop}" stroke-opacity=".35" stroke-width=".7"/>`
      + s.text('A', 'bold', 9, -12.5, -3.5, { fill: c.on_pop, anchor: 'middle' }) + s.text(small, 'narrow', 6.5, 12.7, -4, { fill: c.on_pop, anchor: 'middle' })
      + `<circle r="5.500" fill="${shade(c.pop, -0.07)}"/>`;

    // Dots on the edge of the platter, and the little lamp that shows whether it keeps its speed.
    const rim = s.id('rim'), beam = s.id('beam'), [steel, steelFill] = metal(s, [0, 0, 1, 1], ['#8b8c94', '#e6e6ea', '#8f9098', '#4a4b52']);
    const platter = `<radialGradient id="${rim}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="101"><stop offset=".91" stop-color="#3b3b41"/><stop offset=".935" stop-color="#8e8f97"/><stop offset=".97" stop-color="#6b6c74"/><stop offset="1" stop-color="#2e2e33"/></radialGradient>`
      + `<circle r="101" fill="url(#${rim})"/><g ${s.playing ? s.spin(46) : ''}><circle r="97.500" fill="none" stroke="#f1f1f4" stroke-width="2.200" stroke-dasharray="1.700 3.404"/></g>`
      + (s.playing ? `<radialGradient id="${beam}" gradientUnits="userSpaceOnUse" cx="-76" cy="70" r="46"><stop stop-color="${glow}" stop-opacity=".95"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient><path d="M-100.500 -10A101 101 0 0 0 10 100.500L9.400 94A94.500 94.500 0 0 1 -94 -9.400Z" fill="url(#${beam})"/>` : '');

    const [tube, tubeFill] = metal(s), [weight, weightFill] = metal(s, [0, 0, 0, 1], ['#3f4046', '#c9cad0', '#85868e', '#2c2d32']);
    const bend = 'M0 0H36C56 0 60 -9.500 79 -9.500C92 -9.500 98 -8 107 -5.800';
    const arm = `${tube}${weight}<path d="M-26 0H0" stroke="#8b8c94" stroke-width="4"/><rect x="-39" y="-8.500" width="19" height="17" rx="2.500" fill="${weightFill}"/><path d="M-35.500 -8.500V8.500M-23.500 -8.500V8.500" stroke="#000" stroke-opacity=".35"/>`
      + `<g fill="none" stroke-linecap="round"><path d="${bend}" stroke="#55565e" stroke-width="4.400"/><path d="${bend}" stroke="#d3d4d9" stroke-width="2.800"/><path d="${bend}" transform="translate(0 -.6)" stroke="#fff" stroke-width=".9"/></g>`
      + `<g transform="translate(107 -5.800) rotate(13)"><rect x="-4" y="-3.200" width="7" height="6.400" rx="1.200" fill="${tubeFill}"/><path d="M3 -5.500H22L27.500 -2.500V3L22 5.500H3Z" fill="#26262b"/><path d="M3 -5.500H22L27.500 -2.500" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width=".8"/><rect x="12" y="-4" width="13" height="8" rx="1.500" fill="${c.second}"/><path d="M14 5.500C14 11 17 12.500 21 12" fill="none" stroke="#c9cad0" stroke-width="1.600" stroke-linecap="round"/></g>`;
    const flat = `<path d="M-39 -8.500H-20V8.500H-39Z"/><path d="M-20 0H0" stroke="#000" stroke-width="4"/><path d="${bend}" fill="none" stroke="#000" stroke-width="4.400" stroke-linecap="round"/><path d="M107 -11L133 -4V4L128 6L105 0Z"/>`;

    return s.body({ round: 16 })
      + (s.bare ? '' : lit(s, '<rect x="1" y="1" width="538" height="218" rx="15.500"/>', light ? { top: 0.35, foot: 0.06 } : { top: 0.06, foot: 0.17 }) + `<path d="M16.500 1.500H523.500" stroke="#fff" stroke-opacity=".22" stroke-linecap="round"/>`)
      + (s.bare ? '' : `<radialGradient id="well"><stop offset=".84" stop-opacity="${light ? 0.34 : 0.55}"/><stop offset=".92" stop-opacity="${light ? 0.1 : 0.2}"/><stop offset="1" stop-opacity="0"/></radialGradient><circle cx="${X + 1}" cy="${Y + 3}" r="116" fill="url(#well)"/>`)
      + `<g transform="translate(${X} ${Y})">${platter}${vinyl(s, 93, 36)}<g fill="none">${grooves}</g>${sheen(s, 37, 92, [[-40, 1], [140, 1], [62, 0.4], [242, 0.4]])}<g ${s.spin(1.8)}>${label}</g>`
      + `${steel}<circle r="3.600" fill="${steelFill}"/><circle cx="-.8" cy="-.9" r="1.100" fill="#fff"/></g>`
      + `<g transform="translate(${PIVOT})"><circle r="24" fill="${s.bare ? '#2b2b30' : low}"/><circle r="23.500" fill="none" stroke="#fff" stroke-opacity=".14"/><circle r="17" fill="${steelFill}"/><circle r="13" fill="#3a3b41"/></g>`
      + `<g transform="translate(${PIVOT[0] + (lifted ? 5 : 2.5)} ${PIVOT[1] + (lifted ? 8 : 4)})" opacity="${lifted ? 0.2 : 0.38}"><g ${place}><g ${ride}>${flat}</g></g></g>`
      + `<g transform="translate(${PIVOT})"><g ${place}><g ${ride}>${arm}</g></g><circle r="9" fill="${steelFill}"/><circle r="4.200" fill="#2c2d32"/><circle cx="-1" cy="-1.200" r="1.300" fill="#fff" fill-opacity=".7"/></g>`
      + `<g transform="translate(29 197)"><circle r="6.500" fill="${s.bare ? '#2b2b30' : low}"/><circle r="4.200" fill="${s.playing ? mix(glow, '#ffffff', 0.35) : '#55565e'}"/>${s.playing ? `<circle r="11" fill="${glow}" fill-opacity=".28"/>` : ''}</g>`
      + s.cover(302, 24, 92) + s.logo(490, 24, 26)
      + s.text(s.title, 'bold', [23, 21, 19].find((size) => s.wide(s.title, 'bold', size) <= 214) || 23, 302, 148, { room: 214 })
      + s.text(s.artist, 'medium', 15, 302, 170, { room: 214, fill: c.soft })
      + s.time('medium', 13, 302, 196, { room: 214 });
  },
};
