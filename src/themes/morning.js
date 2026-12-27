import { mix, shade } from '../palette.js';
import { n, range } from '../sheet.js';

const ROOM = '#14213b', SUN = 146;
// Each ridge: its colour before dawn and in the morning, then the points its outline bends around.
const RIDGES = [
  ['#3d5e93', '#a7c1dd', [-20, 128, 30, 118, 74, 126, 112, 110, 146, 124, 190, 128, 232, 106, 262, 92, 292, 104, 330, 120, 372, 108, 410, 98, 450, 114, 500, 108]],
  ['#325283', '#7f9fc8', [-20, 126, 24, 136, 66, 130, 120, 143, 176, 138, 226, 129, 280, 137, 330, 140, 380, 128, 430, 120, 500, 134]],
  ['#27436f', '#5c7fae', [-20, 148, 40, 142, 92, 152, 150, 158, 210, 149, 268, 146, 330, 156, 396, 149, 440, 142, 500, 146]],
  ['#1b3157', '#3b5d8b', [-20, 158, 30, 160, 84, 170, 150, 176, 220, 170, 290, 162, 350, 170, 410, 172, 460, 164, 500, 160]],
];
const PINES = [[14, 164, 17], [23, 166, 24], [34, 167, 19], [44, 168, 27], [55, 171, 15], [66, 173, 20], [262, 170, 14], [271, 169, 21], [281, 168, 16], [292, 168, 24], [303, 169, 18], [344, 173, 17], [353, 175, 13], [438, 171, 22], [449, 170, 17], [460, 168, 26]];
const FOG = [[90, 140, 190, 9, 34], [350, 134, 170, 8, -40], [210, 158, 230, 11, -46], [430, 160, 170, 9, 38], [80, 180, 210, 11, 52], [330, 183, 220, 12, -44]];
const BIRDS = [[0, 0, 1], [19, 8, 0.8], [35, 2, 0.7], [-17, 12, 0.75], [54, 13, 0.6]];

function ridge(p) {
  let d = `M${p[0]} 210V${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  return `${d}L${p.at(-2)} ${p.at(-1)}V210Z`;
}
const pine = ([x, y, h]) => range(3, (i) => {
  const top = y - h + i * h * 0.24, wide = h * (0.15 + i * 0.075);
  return `M${x} ${n(top, 1)}L${n(x + wide, 1)} ${n(top + h * 0.44, 1)}H${n(x - wide, 1)}Z`;
}) + `M${x - 1} ${y - 3}h2v9h-2z`;

export default {
  name: 'Morning blues', group: 'Places', size: [480, 260],
  about: 'A window at the blue hour. Mist drifts between the hills, and the sun comes up on the last note.',
  draw(s) {
    const { c } = s, rest = s.shown ? 1 : 0.12, cup = mix(c.pop, '#33507f', 0.25);
    const follow = (place, steps) => (s.resting ? `style="${place(rest)}"` : s.along(place, steps));
    const dawn = (night, day) => follow((share) => `fill:${mix(night, day, share ** 1.4)}`, 5);
    const layer = (i) => `<path d="${ridge(RIDGES[i][2])}" ${dawn(RIDGES[i][0], RIDGES[i][1])}/>`;
    const fog = (from, to) => FOG.slice(from, to).map(([x, y, rx, ry, by], i) => `<g ${s.loop(`0%{transform:translateX(${-by}px)}100%{transform:translateX(${by}px)}`, 26 + i * 7, { back: true, delay: -9 * i - 6 })}><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry * 1.5}" fill="url(#mist)"/></g>`).join('');
    const stars = range(16, () => { const x = s.dice.between(16, 464), y = s.dice.between(14, 84), r = s.dice.pick([0.7, 0.9, 1.2]); return `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; });
    const birds = `<g ${s.loop('0%{transform:translate(400px,30px)}100%{transform:translate(-330px,-12px)}', 70, { ease: 'linear', delay: -28, base: 'transform:translate(80px,10px)' })}>${BIRDS.map(([x, y, size], i) => `<g transform="translate(${130 + x} ${50 + y}) scale(${size})"><path d="M-8 -2.500Q-4 -5.500 0 0Q4 -5.500 8 -2.500" fill="none" stroke="#142646" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" ${s.loop('0%,55%{transform:none}70%,85%{transform:scaleY(-.5)}100%{transform:none}', 1.3 + i * 0.17, { delay: -i * 0.4 })}/></g>`).join('')}</g>`;
    const steam = ['M383 154C376 144 390 136 384 124S380 106 387 97', 'M392 155C399 143 387 135 393 121S401 104 394 90', 'M401 154C395 146 407 138 402 128S400 114 406 107'].map((d, i) => `<path d="${d}" ${s.loop('0%{transform:translateY(8px);opacity:0}35%{opacity:.75}100%{transform:translateY(-14px);opacity:0}', 5.4, { delay: -1.8 * i - 1, ease: 'linear', base: 'opacity:.6' })}/>`).join('');
    return `<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0e2047"/><stop offset="1" stop-color="#4470ac"/></linearGradient><linearGradient id="day" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#6796cb"/><stop offset=".6" stop-color="#b4d0e8"/><stop offset="1" stop-color="#e4ecef"/></linearGradient>`
      + `<radialGradient id="warm"><stop stop-color="#ffc58c"/><stop offset=".45" stop-color="#ffd3a6" stop-opacity=".55"/><stop offset="1" stop-color="#ffe2c4" stop-opacity="0"/></radialGradient><radialGradient id="mist"><stop stop-color="#e6eef8" stop-opacity=".62"/><stop offset=".5" stop-color="#dbe7f4" stop-opacity=".34"/><stop offset="1" stop-color="#dbe7f4" stop-opacity="0"/></radialGradient><linearGradient id="thin" gradientUnits="userSpaceOnUse" x1="0" y1="92" x2="0" y2="154"><stop stop-color="#f2f7fd" stop-opacity="0"/><stop offset="1" stop-color="#f2f7fd"/></linearGradient>`
      + `<clipPath id="wall"><rect x=".5" y=".5" width="479" height="259" rx="14"/></clipPath><g clip-path="url(#wall)"><rect width="480" height="200" fill="url(#night)"/><path d="${stars}" fill="#dfeafc" ${follow((share) => `opacity:${n(Math.max(0.9 - share * 1.5, 0))}`, [0.6])}/><rect width="480" height="150" fill="url(#day)" ${follow((share) => `opacity:${n(share ** 1.4)}`, 5)}/>`
      + `<g ${follow((share) => `opacity:${n(0.04 + 0.96 * share ** 2.3)}`, 5)}><g transform="translate(${SUN} 128)"><ellipse rx="210" ry="76" fill="url(#warm)" ${s.pulse((level) => `transform:scale(${n(0.94 + 0.12 * level)})`, { beats: 2 })}/></g></g>`
      + `<circle cx="${SUN}" cy="0" r="21" fill="#fff0d2" ${follow((share) => `transform:translateY(${n(262 - 150 * share)}px)`)}/>`
      + layer(0) + fog(0, 2) + layer(1) + (s.resting ? '' : birds) + fog(2, 4) + layer(2)
      + `<path d="M204 152v-9l8 -6 8 6v9zM215 139v-5h2.500v7z" fill="#1a2f54"/><path d="M209.500 145h5v4h-5z" fill="#ffd58a"/>${layer(3)}`
      + `<path d="${PINES.map(pine).join('')}" ${dawn('#152848', '#294871')}/>${fog(4, 6)}`
      + `<path d="M0 0H480V200H470V10H326V200H318V10H10V200H0Z" fill="${ROOM}"/><path d="M11 10V190M327 10V190" ${follow((share) => `stroke:${mix('#2b4470', '#c9d8ea', share)}`)} stroke-width="2"/>`
      + `<rect y="188" width="480" height="72" fill="${ROOM}"/><path d="M0 188H480V199H0Z" ${dawn('#2a426c', '#7f9dc3')}/><path d="M382 195H404L436 199H392Z" fill="#0d1930" fill-opacity=".4"/>`
      + `<g fill="none" stroke="url(#thin)" stroke-width="4.500" stroke-linecap="round"><g transform="translate(392 156)"><g ${s.pulse((level) => `transform:skewX(${n(7 - 14 * level)}deg)`, { band: 'mid', beats: 2, rest: 0.5 })}><g transform="translate(-392 -156)">${s.resting ? '' : steam}</g></g></g></g>`
      + `<path d="M410 165h5a9 9 0 0 1 0 18h-6" fill="none" stroke="${shade(cup, -0.08)}" stroke-width="4.500"/><path d="M373 158H411V186A10 10 0 0 1 401 196H383A10 10 0 0 1 373 186Z" fill="${cup}"/><path d="M397 158H411V186A10 10 0 0 1 401 196H391Q397 192 397 184Z" fill="${shade(cup, -0.08)}"/><ellipse cx="392" cy="158" rx="19" ry="4.500" fill="${shade(cup, 0.12)}"/><ellipse cx="392" cy="158.600" rx="15.500" ry="3" fill="#2a1a18"/>`
      + s.text(s.title, 'bold', 22, 28, 228, { room: 384, fill: '#f1f6fd' }) + s.text(s.artist, 'medium', 14.5, 28, 247, { room: 276, fill: '#a9bddb' })
      + s.logo(428, 216, 24, '#f1f6fd') + s.time('medium', 13, 414, 247, { fill: '#a9bddb', anchor: 'end' })
      + `</g><rect x=".5" y=".5" width="479" height="259" rx="14" fill="none" stroke="${s.border === c.body ? ROOM : s.border}"/>`;
  },
};
