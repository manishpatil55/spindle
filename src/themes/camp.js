import { mix, shade } from '../palette.js';
import { n, range } from '../sheet.js';

const FIRE = [304, 204];
// Middle, foot, height. The last number is how much firelight its near side catches.
const BACK = [[8, 182, 62], [30, 184, 78], [54, 182, 56], [76, 183, 68], [214, 182, 50], [232, 183, 64], [252, 182, 46], [350, 182, 58], [372, 183, 76]];
const FRONT = [[-2, 196, 96, 0.2], [24, 199, 72, 0.3], [250, 190, 62, 0.75], [398, 192, 112, 0.9], [428, 197, 140, 0.55], [456, 196, 104, 0.35]];
const LOGS = [[195, 47], [-13, 49], [177, 56], [2, 54]]; // angle and length
const STONES = [[-47, -4, 8, 8], [47, -4, 8, 8], [-33, 0, 9, 9], [33, 0, 9, 8], [-17, 3, 9, 8], [17, 3, 9, 9], [0, 4, 9, 7]];
const FLAMES = [['#e4502c', 1, 1], ['#ff9536', 0.7, 6], ['#ffd967', 0.42, 12]];
const FLAME = 'M0 5C-22 5 -29 -7 -25 -22C-22 -32 -14 -35 -16 -49C-7 -45 -4 -38 -5 -30C3 -40 4 -55 -2 -70C16 -59 22 -44 17 -29C21 -31 23 -35 23 -41C31 -27 28 5 0 5Z';

/** A pine, or only its right or left side. */
const pine = ([x, y, h], side = 0) => range(4, (i) => {
  const top = y - h + i * h * 0.19, foot = top + h * 0.32, wide = h * (0.1 + i * 0.05);
  return `M${x} ${n(top)}L${n(side < 0 ? x : x + wide)} ${n(foot)}L${n(side > 0 ? x : x - wide)} ${n(foot)}Z`;
});

export default {
  name: 'Campfire', group: 'Places', size: [460, 260],
  about: 'The flames and sparks jump with the bass, and the logs burn down to embers by the end of the song.',
  draw(s) {
    const { c } = s, tent = mix(c.pop, '#17303a', 0.12), ground = '#0f2329';
    const follow = (look, steps) => (s.resting ? `style="${look(1)}"` : s.along(look, steps));
    const strong = (share) => (s.resting ? 0.25 : share < 0.72 ? 1 : 1 - ((share - 0.72) / 0.28) * 0.62), power = (look) => follow((share) => look(strong(share)), [0.72]);
    const stars = range(44, () => { const x = s.dice.between(8, 452), y = s.dice.between(8, 112), r = s.dice.pick([0.6, 0.8, 0.8, 1.2]); return x < 270 && y > 16 && y < 76 ? '' : `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; });
    const lit = FRONT.map((tree) => `<path d="${pine(tree, tree[0] < FIRE[0] ? 1 : -1)}" fill="#a8623a" fill-opacity="${n(tree[3] * 0.42)}"/>`).join('');
    const logs = LOGS.map(([angle, long], i) => {
      const short = (share) => 1 - 0.58 * share, over = Math.abs(angle) > 90 ? ' scale(1 -1)' : '';
      return `<g transform="translate(0 ${i > 1 ? 6 : 1}) rotate(${angle})${over}"><g ${follow((share) => `transform:scaleX(${n(short(share), 3)})`)}><path d="M0 -5H${long}V5H0Z" fill="${i > 1 ? '#7d4a2c' : '#663a24'}"/><path d="M0 -5H${long}V-2H0Z" fill="${i > 1 ? '#a8663a' : '#87502f'}"/><path d="M0 -5H${n(long * 0.56)}l-3 3 4 3 -3 4H0Z" fill="#1b1211"/><path d="M${n(long * 0.56)} -5l-3 3 4 3 -3 4" fill="none" stroke="#ff7a35" stroke-width="1.6"/></g><g ${follow((share) => `transform:translateX(${n(long * short(share))}px)`)}><ellipse rx="2.8" ry="5" fill="#d9a06a"/><ellipse rx="1.3" ry="2.6" fill="none" stroke="#a8683c" stroke-width=".9"/></g></g>`;
    }).join('');
    const flames = s.resting ? '' : FLAMES.map(([fill, size, band], i) => `<g ${s.pulse((level) => `transform:scale(${n(0.88 + 0.16 * level)},${n(0.6 + 0.62 * level)})`, { band, rest: 0.45 })}><g transform="scale(${i % 2 ? -size : size} ${size})"><path d="${FLAME}" fill="${fill}" ${s.loop('0%{transform:skewX(-5deg)}100%{transform:skewX(6deg)}', 0.7 + i * 0.23, { back: true, delay: -i * 0.3 })}/></g></g>`).join('');
    const sparks = s.resting ? '' : `<g ${s.pulse((level) => `transform:translateY(${n(8 - 30 * level)}px)`)}>${range(10, (i) => {
      const from = s.dice.between(-14, 14), to = s.dice.between(-38, 44), high = s.dice.between(74, 138), seconds = s.dice.between(2, 3.8);
      return `<circle r="${s.dice.pick([1.1, 1.4, 1.9])}" fill="${s.dice.pick(['#ffd967', '#ffa04a'])}" ${s.loop(`0%{transform:translate(${n(from)}px,-26px);opacity:0}12%{opacity:1}60%{opacity:1}100%{transform:translate(${n(to)}px,${n(-high)}px);opacity:0}`, seconds, { delay: -seconds * (i / 10), ease: 'ease-out', base: `transform:translate(${n((from + to) / 2)}px,${n(-high * 0.7)}px)` })}/>`;
    })}</g>`;
    const smoke = s.resting ? '<path d="M2 -12C-8 -28 12 -38 4 -56S-6 -84 6 -104" fill="none" stroke="url(#smoke)" stroke-width="5" stroke-linecap="round"/>' : '';
    return `<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0a1a2c"/><stop offset="1" stop-color="#2a5f70"/></linearGradient><radialGradient id="light"><stop stop-color="#ff9a48" stop-opacity=".5"/><stop offset=".4" stop-color="#ff8a3c" stop-opacity=".2"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></radialGradient><linearGradient id="smoke" gradientUnits="userSpaceOnUse" x1="0" y1="-10" x2="0" y2="-104"><stop stop-color="#a9bcc4" stop-opacity=".5"/><stop offset="1" stop-color="#a9bcc4" stop-opacity="0"/></linearGradient><clipPath id="view"><rect x=".5" y=".5" width="459" height="259" rx="14"/></clipPath><clipPath id="soil"><path d="M0 188Q110 180 230 187T460 184V260H0Z"/></clipPath>`
      + `<g clip-path="url(#view)"><rect width="460" height="200" fill="url(#night)"/><path d="${stars}" fill="#e2eef2" fill-opacity=".85"/>`
      + `<path d="M0 142L40 118L66 130L112 96L150 126L178 112L226 144L268 120L316 82L352 112L380 100L426 134L460 116V200H0Z" fill="#1f4a5a"/><path d="M112 96L128 109L118 116L108 110L96 115L94 109ZM316 82L334 97L322 105L312 97L298 103L297 97Z" fill="#7fa6b0" fill-opacity=".55"/><path d="M0 162L58 148L120 158L190 146L262 160L330 146L400 158L460 148V200H0Z" fill="#183d4b"/>`
      + `<path d="${BACK.map((tree) => pine(tree)).join('')}M0 178H460V200H0Z" fill="#122f3a"/>`
      + `<g transform="translate(${FIRE.join(' ')})"><g ${power((k) => `opacity:${n(k)}`)}><circle cy="-24" r="150" fill="url(#light)" ${s.pulse((level) => `transform:scale(${n(0.85 + 0.25 * level)})`)}/></g></g>`
      + `<path d="${FRONT.map((tree) => pine(tree)).join('')}" fill="#0b1f27"/><g ${power((k) => `opacity:${n(k)}`)}><g ${s.pulse((level) => `opacity:${n(0.45 + 0.55 * level)}`)}>${lit}</g></g>`
      + `<path d="M0 188Q110 180 230 187T460 184V260H0Z" fill="${ground}"/><g clip-path="url(#soil)"><g transform="translate(${FIRE[0]} 212)"><g ${power((k) => `transform:scale(${n(0.45 + 0.55 * k)});opacity:${n(0.35 + 0.65 * k)}`)}><g ${s.pulse((level) => `transform:scale(${n(0.9 + 0.16 * level)})`)}><ellipse rx="172" ry="33" fill="#1c2f2c"/><ellipse rx="118" ry="23" fill="#3a3a2b"/><ellipse rx="70" ry="14.5" fill="#6b4a2c"/></g></g></g></g>`
      + `<path d="M54 208L36 219M214 203L232 212" stroke="#c9b48c" stroke-opacity=".6"/><path d="M166 124L76 130L46 204L130 212Z" fill="${shade(tent, -0.16)}"/><path d="M121 127L76 130L46 204L88 208Z" fill="${shade(tent, -0.2)}"/><path d="M166 124L130 212L216 208Z" fill="${tent}"/><path d="M166 124L216 208L200 208.700Z" fill="${shade(tent, 0.08)}"/><path d="M165 138L148 211L188 209.300Z" fill="${s.resting ? '#10181d' : '#ffcf7a'}"/><path d="M165 138L148 211L157 210.700Q168 176 165 138Z" fill="${shade(tent, -0.1)}"/>`
      + `<path transform="translate(170 209)" d="M-1 0C-2 -7 1 -11 5 -15L4 -20L7.5 -18.500L9.5 -20L10.5 -17L15 -14.500L14 -12.500L10 -12C12 -8 12 -4 12.5 0H8.500L8 -4L6.5 0ZM0 -1Q-6 0 -8 -5" fill="#1a1614" stroke="#1a1614" stroke-linecap="round" stroke-linejoin="round"/>`
      + `<path d="M374 201H446V214H374Z" fill="#5a3523"/><path d="M374 201H446V205H374Z" fill="#8a5431"/><ellipse cx="374" cy="207.5" rx="4" ry="6.5" fill="#d9a06a"/><ellipse cx="374" cy="207.5" rx="2" ry="3.5" fill="none" stroke="#a8683c"/>`
      + `<g transform="translate(410 197) rotate(14)"><path d="M-2 -58H2V-14H-2ZM-3.5 -68H3.500L2.5 -57H-2.500Z" fill="#3c2318"/><path d="M0 -22C8 -22 10 -16 8 -10C7 -5 13 -2 13 6C13 16 7 20 0 20S-13 16 -13 6C-13 -2 -7 -5 -8 -10C-10 -16 -8 -22 0 -22Z" fill="#c67a3c"/><path d="M0 -22C-8 -22 -10 -16 -8 -10C-7 -5 -13 -2 -13 6C-13 16 -7 20 0 20C-9 14 -9 4 -4 -4C-1 -10 -5 -16 0 -22Z" fill="#eba35c"/><circle cy="-4" r="4" fill="#3c2318"/><path d="M-5 9H5" stroke="#3c2318" stroke-width="2"/></g>`
      + `<g transform="translate(${FIRE.join(' ')})">${logs}<g ${power((k) => `transform:scale(${n(k)})`)}>${flames}</g>${sparks}${smoke}<path d="M-13 1L-6 -5L1 -1L7 -6L14 1L8 6H-8Z" fill="${s.resting ? '#8f3a22' : '#ff7a35'}" ${s.pulse((level) => `opacity:${n(0.55 + 0.45 * level)}`, { band: 3 })}/></g>`
      + `<g transform="translate(${FIRE[0]} 219)"><path d="${STONES.map(([x, y, w, h]) => `M${x - w} ${y}C${x - w} ${n(y - h * 1.3)} ${n(x + w * 0.7)} ${n(y - h * 1.5)} ${x + w} ${n(y - h * 0.2)}Q${x + w} ${n(y + h * 0.5)} ${n(x + w * 0.5)} ${n(y + h * 0.5)}H${n(x - w * 0.6)}Q${x - w} ${n(y + h * 0.5)} ${x - w} ${y}Z`).join('')}" fill="#46565c" stroke="#1c2a2c" stroke-width="1.2"/><path d="${STONES.map(([x, y, w, h]) => `M${n(x - w * 0.55)} ${n(y - h * 0.62)}Q${x} ${n(y - h * 1.12)} ${n(x + w * 0.5)} ${n(y - h * 0.72)}`).join('')}" fill="none" stroke="#d98a52" stroke-width="1.5" stroke-linecap="round" ${power((k) => `opacity:${n(k)}`)}/></g>`
      + s.text(s.title, 'bold', 23, 22, 41, { room: 262, fill: '#f6f3ea' }) + s.text(s.artist, 'medium', 14.5, 22, 62, { room: 262, fill: '#b9cdd3' })
      + s.logo(414, 20, 24, '#f6f3ea') + s.time('medium', 13, 22, 243, { fill: '#a9bfc5' })
      + `</g><rect x=".5" y=".5" width="459" height="259" rx="14" fill="none" stroke="${s.border === c.body ? '#0a1a2c' : s.border}"/>`;
  },
};
