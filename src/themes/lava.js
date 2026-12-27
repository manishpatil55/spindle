import { metal } from '../hifi.js';
import { mix, shade } from '../palette.js';
import { n, range } from '../sheet.js';

const FLOOR = 238, ROOF = 62; // of the liquid
const GLASS = 'M89 58H141L167 240H63Z';
const BLOBS = [[-15, 15, 9, 0.3], [13, 18, 13, 0.62], [-4, 11, 7, 1.8], [5, 21, 17, 0.02], [-12, 9, 6, 1.42], [10, 8, 5, 1.1]]; // x, size, bars of music to cross, how far it has come (1 is the top, 2 back down)

export default {
  name: 'Lava lamp', group: 'Places', size: [230, 390],
  about: 'An hourglass that runs upward: the wax starts at the bottom of the lamp and has all risen when the song ends.',
  draw(s) {
    const c = s.mode === 'light' && s.bare ? s.on(null) : s.c, light = s.mode === 'light', on = !s.resting;
    const wax = c.pop, plain = c.second === c.ink, other = plain ? shade(c.pop, -0.22) : s.on(null).second;
    const hot = mix(shade(wax, 0.12), '#ffe9a8', 0.45), low = on ? shade(other, plain ? 0 : -0.08) : mix(other, '#15151a', 0.62), high = shade(low, on ? -0.13 : -0.05);
    const wall = c.body, tone = (share) => mix(wall, on ? wax : c.ink, on ? share : share * 0.4), wood = mix(light ? '#8a5a3a' : '#4a2d20', c.body, light ? 0 : 0.25), plate = s.on(wood);
    const at = (place) => (s.resting ? `style="${place(0)}"` : s.along(place));

    // Two pools: the lower one empties while the upper one fills.
    const pool = (y, r, from, to) => `<g ${at((p) => `transform:translateY(${n(from + (to - from) * p)}px)`)}><ellipse cx="115" cy="${y}" rx="${r}" ry="70"/></g>`;
    const blobs = on ? BLOBS.map(([x, r, bars, start]) => {
      const seconds = s.beat * 4 * bars, come = start + s.dice.between(0, 0.25);
      const swim = s.loop(`0%{transform:translate(0,0) scale(1.25,.8)}14%{transform:translate(${n(x * 0.2)}px,-14px) scale(1.1,1)}30%{transform:translate(${n(-x * 0.4)}px,-56px) scale(.86,1.2)}62%{transform:translate(${n(x * 0.3)}px,-122px) scale(.9,1.08)}88%{transform:translate(${n(-x * 0.2)}px,-176px) scale(1,.94)}100%{transform:translate(0,-190px) scale(1.1,.8)}`, seconds, { back: true, delay: -seconds * come });
      return `<g transform="translate(${115 + x} ${FLOOR + 2})"><g ${swim}><circle r="${r}" ${s.pulse((level) => `transform:scale(${n(0.92 + 0.22 * level)})`)}/></g></g>`;
    }).join('') : '';
    const lava = `<g clip-path="url(#glass)"><path d="${GLASS}" fill="url(#liquid)"/><g filter="url(#goo)" fill="${on ? wax : mix(wax, '#1a1a20', 0.35)}">${pool(258, 66, 0, 58)}${on ? pool(12, 44, -34, 44) : ''}${blobs}</g><path d="${GLASS}" fill="url(#depth)"/></g>`;

    const arch = (r, share, band) => `<path d="M${115 - r} 300V${168}A${r} ${r} 0 0 1 ${115 + r} 168V300Z" fill="${tone(share)}" ${on ? s.pulse((level) => `opacity:${n(0.62 + 0.38 * level)}`, { band }) : ''}/>`;
    const [steel, turned] = metal(s, [0, 0, 1, 0], ['#6b686e', '#fbf9f4', '#aeabaa', '#4a474d']), shadow = '#77747a', bright = '#f4f1ea';
    const holes = range(7, (i) => `<circle cx="${n(115 + Math.sin((i - 3) * 0.42) * 42)}" cy="${n(286 + Math.cos((i - 3) * 0.42) * 7)}" r="1.900"/>`);
    const lamp = `${steel}<path d="M97 16H133L141 60H89Z" fill="${turned}"/><ellipse cx="115" cy="16" rx="18" ry="2.600" fill="${bright}"/>`
      + lava + `<path d="${GLASS}" fill="url(#thick)"/><path d="M96 68L75 232H81L99.500 68Z" fill="#fff" fill-opacity=".42"/><path d="M102 68L86 232H87.500L103 68Z" fill="#fff" fill-opacity=".2"/><path d="M134.500 68L154 232H157.500L137 68Z" fill="#fff" fill-opacity=".2"/>`
      + `<path d="M61 236H169L145 268H85Z" fill="${turned}"/><path d="M61 236H169L145 268H85Z" fill="#000" fill-opacity=".12"/><path d="M85 268H145L168 302H62Z" fill="${turned}"/>`
      + `<path d="M61 236H169L166.500 240H63.500Z" fill="${on ? hot : shadow}"/><path d="M85 266.500H145V269.500H85Z" fill="#55525a"/><g fill="${on ? hot : '#3c3a40'}" ${on ? s.pulse((level) => `opacity:${n(0.4 + 0.6 * level)}`) : ''}>${holes}</g>`;

    return `<clipPath id="wall"><rect x="1" y="1" width="228" height="388" rx="14"/></clipPath><clipPath id="glass"><path d="${GLASS}"/></clipPath>`
      // Blur, then cut at half: things that come close run together. The lamp below lights their undersides.
      + `<filter id="goo" filterUnits="userSpaceOnUse" x="58" y="50" width="114" height="196" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="5"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 22 -10" result="wax"/><feOffset dx="-1" dy="-6"/><feComposite in="wax" operator="out" result="under"/><feFlood flood-color="${hot}" flood-opacity="${on ? 0.8 : 0.15}"/><feComposite in2="under" operator="in" result="lit"/><feMerge><feMergeNode in="wax"/><feMergeNode in="lit"/></feMerge></filter>`
      + `<linearGradient id="thick"><stop stop-color="#000" stop-opacity=".34"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient><radialGradient id="glow"><stop stop-color="${on ? hot : wall}" stop-opacity=".6"/><stop offset=".45" stop-color="${wax}" stop-opacity=".22"/><stop offset="1" stop-color="${wax}" stop-opacity="0"/></radialGradient><linearGradient id="liquid" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${high}"/><stop offset="1" stop-color="${low}"/></linearGradient><linearGradient id="depth" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${shade(high, -0.1)}" stop-opacity=".3"/><stop offset=".55" stop-color="${high}" stop-opacity="0"/></linearGradient>`
      + `<rect x=".5" y=".5" width="229" height="389" rx="14" fill="${s.bare ? 'none' : wall}" stroke="${s.border}"/>`
      + `<g clip-path="url(#wall)">${s.bare ? '' : arch(104, 0.1, 'treble') + arch(84, 0.22, 'mid') + arch(64, 0.38, 'bass')}${on && !s.bare ? `<g transform="translate(115 200)"><circle r="150" fill="url(#glow)" ${s.pulse((level) => `opacity:${n(0.55 + 0.45 * level)}`, { beats: 2 })}/></g>` : ''}<path d="M0 296H230V390H0Z" fill="${wood}"/><path d="M0 296H230V308H0Z" fill="${shade(wood, 0.08)}"/><path d="M0 308H230V311H0Z" fill="${shade(wood, -0.09)}"/><ellipse cx="115" cy="302" rx="66" ry="4" fill="#000" fill-opacity=".4"/></g>${lamp}`
      + s.text(s.title, 'bold', 18, 18, 336, { room: 158, fill: plate.ink }) + s.text(s.artist, 'medium', 13.5, 18, 355, { room: 158, fill: plate.ink }) + s.time('medium', 12, 18, 374, { room: 194, fill: plate.soft })
      + s.logo(190, 322, 24, plate.ink);
  },
};
