import { mix } from '../palette.js';
import { n, range } from '../sheet.js';

const SEA = 150;
// The day as colours, each from a share of the song.
const SKY = [[0, '#2f4a80'], [0.14, '#62a6cf'], [0.5, '#3d9ad8'], [0.72, '#5fa9cf'], [0.84, '#6f8fb4'], [0.92, '#3b4c80'], [1, '#0f1d3d']];
const GLOW = [[0, '#ff9d86'], [0.14, '#ffe6c8'], [0.35, '#d3eefa'], [0.6, '#dcf1f6'], [0.76, '#fff0cc'], [0.85, '#ffc49a'], [0.93, '#ff7a5c'], [1, '#b84a63']];
const SUN = [[0, '#ff9b66'], [0.16, '#ffe2a0'], [0.5, '#fff7d6'], [0.76, '#ffe08a'], [0.93, '#ff8648'], [1, '#f4633c']];
const WATER = [[0, '#1b3560'], [0.14, '#1c5c87'], [0.5, '#166a98'], [0.76, '#205a83'], [0.92, '#1a3560'], [1, '#0a1630']];
const CLOUD = [[0, '#c9778a'], [0.14, '#fbe6d6'], [0.4, '#ffffff'], [0.7, '#fff2dc'], [0.9, '#f0906f'], [1, '#33456f']];
const ROCK = [[0, '#14294c'], [0.2, '#2b4f63'], [0.7, '#2d5163'], [0.92, '#152a4d'], [1, '#070f22']];
const WALL = [[0, '#a9b4cd'], [0.2, '#f4f1e8'], [0.75, '#f7ecd6'], [0.92, '#c79a93'], [1, '#4e5e83']];
const CLOUDS = [[92, 62, 1, 34], [262, 92, 0.72, -26], [392, 46, 0.85, 30]];

const between = (keys, share) => {
  const i = Math.max(keys.findIndex(([at]) => at >= share), 1), [[a, one], [b, two]] = [keys[i - 1], keys[i]];
  return mix(one, two, Math.min(Math.max((share - a) / (b - a), 0), 1));
};
const place = (share) => [50 + 352 * share, 173 - 131 * Math.sin(Math.PI * share)];

export default {
  name: 'Daylight', group: 'Places', size: [500, 240],
  about: 'One song is one day: the sun rises with the first note and sets with the last, then the lighthouse comes on.',
  draw(s) {
    const { c } = s, follow = (look, steps) => (s.resting ? `style="${look(1)}"` : s.along(look, steps));
    const paint = (keys, what = 'fill') => follow((share) => `${what}:${between(keys, share)}`, keys.map(([at]) => at).slice(1, -1));
    const sun = follow((share) => { const [x, y] = place(share); return `transform:translate(${n(x)}px,${n(y)}px)`; }, 24);
    const night = follow((share) => `opacity:${n(share < 0.08 ? 0.8 - share * 10 : Math.max((share - 0.86) / 0.14, 0))}`, [0.08, 0.86]);
    const shine = `<circle r="250" ${s.pulse((level) => `opacity:${n(0.7 + 0.3 * level)}`, { band: 'level', beats: 2, rest: 0.6 })}/>`;
    const stars = range(26, () => { const x = s.dice.between(10, 490), y = s.dice.between(10, 118), r = s.dice.pick([0.7, 0.9, 1.3]); return `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; });
    const clouds = CLOUDS.map(([x, y, size, by], i) => `<g transform="translate(${x} ${y}) scale(${size})"><path d="M-40 10a8 8 0 0 1 2 -15.700A14 14 0 0 1 -14 -13A19 19 0 0 1 21 -9A11 11 0 0 1 38 -4.500A7.300 7.300 0 0 1 38 10Z" ${s.loop(`0%{transform:translateX(${-by}px)}100%{transform:translateX(${by}px)}`, 44 + i * 13, { back: true, delay: -20 - i * 9 })}/></g>`).join('');
    const glints = [[34, 0], [25, 7], [30, 13], [17, 20], [11, 27]].map(([wide, y], i) => `<g transform="translate(${i % 2 ? 4 : -3} ${SEA + 5 + y})"><rect x="${-wide}" width="${wide * 2}" height="2.600" rx="1.300" ${s.pulse((level) => `transform:scaleX(${n(0.55 + 0.6 * level)})`, { band: i * 2 + 1 })}/></g>`).join('');
    const swell = (y, by, seconds) => `<path d="M-60 ${y}${range(9, (i) => `m${i % 2 ? 34 : 22} ${i % 3 ? 4 : -4}h${[46, 18, 30][i % 3]}`)}" ${s.loop(`0%{transform:translateX(${-by}px)}100%{transform:translateX(${by}px)}`, seconds, { back: true })}/>`;
    const lamp = s.when(0.87, 'opacity:0', 'opacity:1', 3), lit = (art) => (s.resting ? art : `<g ${lamp}>${art}</g>`);
    return `<clipPath id="view"><rect x=".5" y=".5" width="499" height="239" rx="14"/></clipPath><clipPath id="air"><rect width="500" height="${SEA}"/></clipPath><linearGradient id="beam"><stop stop-color="#ffeebb" stop-opacity="0"/><stop offset="1" stop-color="#ffeebb" stop-opacity=".62"/></linearGradient>`
      + `<g clip-path="url(#view)"><radialGradient id="fades" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="240"><stop stop-color="#fff"/><stop offset=".12" stop-color="#fff" stop-opacity=".85"/><stop offset=".3" stop-color="#fff" stop-opacity=".5"/><stop offset=".6" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="fade" maskUnits="userSpaceOnUse" x="-290" y="-290" width="580" height="580"><circle r="280" fill="url(#fades)"/></mask><linearGradient id="air2" x2="0" y2="1"><stop stop-color="#04102e" stop-opacity=".34"/><stop offset=".5" stop-color="#04102e" stop-opacity="0"/><stop offset=".62" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient><linearGradient id="deep" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".16"/><stop offset=".18" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#020c22" stop-opacity=".55"/></linearGradient><linearGradient id="round"><stop stop-color="#fff" stop-opacity=".25"/><stop offset=".4" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#04102e" stop-opacity=".42"/></linearGradient><rect width="500" height="240" ${paint(SKY)}/><rect width="500" height="${SEA}" fill="url(#air2)"/><g clip-path="url(#air)"><path d="${stars}" fill="#eaf1ff" ${night}/><g ${paint(GLOW)}><g ${sun}><g mask="url(#fade)">${shine}</g></g></g><g ${paint(SUN)}><g ${sun}><circle r="21"/></g></g><g fill-opacity=".9" ${paint(CLOUD)}>${clouds}</g></g>`
      + `<path d="M0 ${SEA}V145Q30 137 62 143T118 147L136 ${SEA}ZM250 ${SEA}Q282 142 306 145T352 ${SEA}Z" fill-opacity=".55" ${paint(ROCK)}/>`
      + `<rect y="${SEA}" width="500" height="90" ${paint(WATER)}/><rect y="${SEA}" width="500" height="90" fill="url(#deep)"/><g ${follow((share) => `opacity:${n(Math.min(share / 0.06, (1 - share) / 0.06, 0.85))}`, [0.051, 0.949])}><g ${paint(SUN)}><g ${follow((share) => `transform:translateX(${n(place(share)[0])}px)`)}>${glints}</g></g></g>`
      + `<g fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="1.600" stroke-linecap="round">${swell(162, 14, 9)}${swell(176, 20, 13)}</g>`
      + `<g ${follow((share) => `transform:translateX(${n(120 + 150 * share)}px)`)}><g transform="translate(0 168)"><g ${s.pulse((level) => `transform:rotate(${n(3 - 6 * level)}deg)`, { beats: 2, rest: 0.5 })}><path d="M-1.500 -4V-35L-19 -8.500H-1.500Z" fill="#fbf4e4"/><path d="M1 -4V-31Q14 -18 16 -8.500H1Z" fill="${c.pop}"/><path d="M-20 -5H19Q16 3 9 3H-11Q-18 2 -20 -5Z" fill="#1a2744"/></g></g></g>`
      + lit(`<g transform="translate(456 92)"><g ${s.pulse((level) => `opacity:${n(0.45 + 0.55 * level)}`, { beats: 2 })}><path d="M0 -2L-270 -34V30L0 3Z" fill="url(#beam)"/></g></g>`)
      + `<path d="M403 177Q412 167 424 165T440 152T462 146T484 154L500 150V183Q484 178 464 182T428 179T403 177Z" ${paint(ROCK)}/><path d="M449 98H463L467 150H445Z" ${paint(WALL)}/><path d="M448.100 110H463.900L464.900 122H447.100ZM446.300 134H465.700L466.700 146H445.500Z" fill="${c.pop}"/><path d="M449 98H463L467 150H445Z" fill="url(#round)"/><path d="M446 95h20v3.500h-20zM449.500 86L456 79L462.500 86zM450 86h1.500v9h-1.500zM460.500 86h1.500v9h-1.500z" ${paint(ROCK)}/>${lit('<rect x="451.500" y="86" width="9" height="9" fill="#fff0b8"/>')}`
      + s.text(s.title, 'bold', 22, 24, 210, { room: 412, fill: '#fff' }) + s.text(s.artist, 'medium', 14.5, 24, 229, { room: 300, fill: '#e3eef8' })
      + s.logo(452, 181, 24, '#fff') + s.time('medium', 13, 476, 229, { fill: '#e3eef8', anchor: 'end' })
      + `</g><rect x=".5" y=".5" width="499" height="239" rx="14" fill="none" stroke="${s.border === c.body ? '#16294d' : s.border}"/>`;
  },
};
