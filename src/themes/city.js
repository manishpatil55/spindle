import { mix } from '../palette.js';
import { n, range } from '../sheet.js';

const GROUND = 206;
// left, right, top; the front row leaves room for the billboard and for the flat with the party.
const FAR = [[0, 26, 118], [26, 54, 92], [54, 78, 126], [150, 178, 100], [178, 204, 80], [204, 236, 112], [236, 256, 66], [256, 290, 104], [290, 316, 84], [316, 350, 118], [350, 372, 74], [372, 404, 98], [404, 430, 122], [430, 462, 88], [462, 500, 110]];
const NEAR = [[0, 30, 140], [30, 208, 132], [208, 244, 156], [248, 290, 118], [294, 366, 142], [370, 404, 104], [408, 446, 134], [450, 500, 120]];
const LAMPS = ['#ffd98c', '#ffc163', '#fff0c4', '#ffb14f'];

const boxes = (list, bottom) => list.map(([l, r, top]) => `M${l} ${top}H${r}V${bottom}H${l}Z`).join('');

export default {
  name: 'Night city', group: 'Places', size: [500, 236],
  about: 'The windows light up one by one as the song plays, and one flat is having a party.',
  draw(s) {
    const { c, dice } = s, follow = (look, steps) => (s.resting ? `style="${look(0.72)}"` : s.along(look, steps));
    // Every window there is, in a random order: each handful has its own moment in the song.
    const panes = NEAR.flatMap(([l, r, top]) => {
      const across = Math.floor((r - l - 6) / 9), pad = (r - l - across * 9 + 4) / 2, list = [];
      for (let y = top + 9; y < GROUND - 12; y += 11) for (let i = 0; i < across; i++) list.push([l + pad + i * 9, y]);
      return list;
    }).filter(([x, y]) => !(x > 292 && x < 364 && y > 144 && y < 190)).map((pane) => [dice.roll(), pane]).sort((a, b) => a[0] - b[0]).map(([, pane]) => pane);
    const window = ([x, y]) => `M${n(x)} ${y}h5v6.500h-5z`, lots = 44, each = panes.length / lots;
    const lit = Array.from({ length: lots }, (_, i) => {
      const d = panes.slice(Math.round(i * each), Math.round((i + 0.82) * each)).map(window).join(''), fill = i % 11 === 7 ? c.pop : LAMPS[i % 4];
      if (s.resting) return i < 7 ? `<path d="${d}" fill="${fill}"/>` : '';
      return `<path d="${d}" fill="${fill}" ${s.when((i + 0.5) / lots, 'opacity:0', 'opacity:1', 0.3)}/>`;
    }).join('');
    const stars = range(34, () => { const x = dice.between(8, 492), y = dice.between(8, 92), r = dice.pick([0.6, 0.8, 1.1]); return `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; });
    const haze = FAR.flatMap(([l, r, top]) => Array.from({ length: 5 }, () => `M${n(dice.between(l + 3, r - 5))} ${n(top + 6 + Math.floor(dice.roll() * 9) * 7)}h2v3h-2z`)).join('');
    // The party: four people in a big window, each following another part of the music.
    const crowd = [[306, 1, 0], [321, 0.86, 6], [337, 1.05, 3], [353, 0.9, 10]].map(([x, size, band], i) => `<g transform="translate(${x} 188) scale(${size})"><g ${s.pulse((level) => `transform:translateY(${n(1.5 - 6 * level)}px) rotate(${n((i % 2 ? 1 : -1) * (5 - 10 * level))}deg)`, { band })}><circle cy="-20" r="3.600"/><path d="M-4.500 6L-4 -11Q0 -17 4 -11L4.500 6Z"/><path d="M-3.500 -11L-8 -${i % 2 ? 21 : 5}M3.500 -11L8 -${i === 2 ? 6 : 22}" stroke="#141128" stroke-width="2.400" stroke-linecap="round"/></g></g>`).join('');
    const party = s.resting ? '<path d="M298 156H362V190H298Z" fill="#1d2747"/>'
      : `<clipPath id="flat"><rect x="298" y="156" width="64" height="34"/></clipPath><g clip-path="url(#flat)"><rect x="298" y="156" width="64" height="34" fill="${c.pop}"/><path d="M298 156H330L312 190H298Z" fill="${c.second === c.ink ? '#ffd98c' : c.second}" ${s.pulse((level) => `opacity:${n(0.15 + 0.85 * level)}`, { beats: 2 })}/><path d="M330 156H362V190H346Z" fill="#fff" ${s.pulse((level) => `opacity:${n(0.4 * level)}`, { band: 'treble' })}/><g fill="#141128">${crowd}</g></g>`;
    const board = '#0b1020', sign = s.on(board), moon = follow((share) => `transform:translate(${n(18 + 464 * share)}px,${n(74 - 48 * Math.sin(Math.PI * share))}px)`, 14);
    const cars = 'M0 0h52a3 3 0 0 1 3 3v11H0zM-57 0h54v14h-54zM-114 0h54v14h-54zM-171 0h54v14h-54z', glass = [-168, -111, -54, 3].map((x) => range(4, (i) => `M${x + 3 + i * 12} 3h8v5h-8z`)).join('');
    const train = s.loop('0%{transform:translateX(-60px)}34%,100%{transform:translateX(690px)}', Math.max(Math.round(s.beat * 32), 12), { delay: -2.6, ease: 'linear', base: 'transform:translateX(250px)' });
    return `<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0c1430"/><stop offset=".6" stop-color="#1e3160"/><stop offset="1" stop-color="#37548a"/></linearGradient><radialGradient id="moon"><stop offset=".2" stop-color="#f6ecd0" stop-opacity=".34"/><stop offset=".5" stop-color="#cfdcf7" stop-opacity=".1"/><stop offset="1" stop-color="#cfdcf7" stop-opacity="0"/></radialGradient><linearGradient id="haze" x2="0" y2="1"><stop offset=".35" stop-color="#6f8fd0" stop-opacity="0"/><stop offset="1" stop-color="#7f9bd6" stop-opacity=".5"/></linearGradient><linearGradient id="near" gradientUnits="userSpaceOnUse" x1="0" y1="74" x2="0" y2="212"><stop stop-color="#141d3a"/><stop offset="1" stop-color="#0c1228"/></linearGradient><radialGradient id="spill"><stop stop-color="${c.pop}" stop-opacity=".55"/><stop offset="1" stop-color="${c.pop}" stop-opacity="0"/></radialGradient><clipPath id="view"><rect x=".5" y=".5" width="499" height="235" rx="14"/></clipPath>`
      + `<g clip-path="url(#view)"><rect width="500" height="236" fill="url(#dusk)"/><path d="${stars}" fill="#cfdcf7" fill-opacity=".8"/>`
      + `<g ${moon}><circle r="64" fill="url(#moon)"/><circle r="15" fill="#f6ecd0"/><path d="M-5 -6a3.500 3.500 0 1 0 .1 0zM5 2a2.500 2.500 0 1 0 .1 0zM-3 7a1.800 1.800 0 1 0 .1 0z" fill="#dccfae"/></g>`
      + `<path d="${boxes(FAR, 210)}M245 66V46h2v20zM360 74V58h2v16z" fill="#233a69"/><path d="${haze}" fill="#8fabdf" fill-opacity=".6"/><rect y="60" width="500" height="150" fill="url(#haze)"/>`
      + `<path d="${boxes(NEAR, 212)}M262 118v-9h16v9zM379 104v-8h16v8zM386 96V74h2v22zM214 156v-8h10v8zM462 120v-7h26v7zM418 134v-6h8v6z" fill="url(#near)"/><path d="M412 126a7 7 0 0 1 14 0v8h-14z" fill="#0d1429"/><path d="${panes.map(window).join('')}" fill="#1d2948"/>${lit}${s.resting ? '' : `<g transform="translate(330 173)"><ellipse rx="74" ry="50" fill="url(#spill)" ${s.pulse((level) => `opacity:${n(0.35 + 0.65 * level)}`)}/></g>`}${party}`
      + `<path d="M386 74h2v24h-2z" fill="#0c1228"/><circle cx="387" cy="73" r="2.200" fill="#ff5a4a" ${s.pulse((level) => `opacity:${n(0.25 + 0.75 * level)}`, { beats: 2 })}/>`
      + `<path d="M58 118v14M96 118v14M142 118v14M180 118v14M58 132l38 -14M142 118l38 14" stroke="#0b1020" stroke-width="3"/>${s.resting ? '' : [[14, 0.07], [9, 0.1], [4, 0.18]].map(([wide, strong]) => `<rect x="${20 - wide / 2}" y="${46 - wide / 2}" width="${214 + wide}" height="${74 + wide}" rx="${3 + wide / 2}" fill="none" stroke="${sign.accent}" stroke-width="${wide}" stroke-opacity="${strong}"/>`).join('')}<rect x="20" y="46" width="214" height="74" rx="3" fill="${sign.accent}"/><rect x="22.500" y="48.500" width="209" height="69" rx="1.500" fill="${board}"/>`
      + s.logo(196, 58, 24, sign.ink) + s.text(s.title, 'bold', 20, 32, 74, { room: 152, fill: sign.ink }) + s.text(s.artist, 'medium', 13.5, 32, 92, { room: 152, fill: sign.soft }) + s.time('medium', 12, 32, 109, { room: 188, fill: sign.accent })
      + `<rect y="${GROUND}" width="500" height="30" fill="#0a1022"/><path d="M0 204.500H500" stroke="#8fabdf" stroke-opacity=".5"/>${s.resting ? '' : `<g transform="translate(0 191)"><g ${train}><path d="${cars}" fill="${mix(c.pop, '#141c38', 0.2)}"/><path d="${glass}" fill="#fff0c4"/><path d="M55 8l46 6H55z" fill="#fff0c4" fill-opacity=".35"/></g></g>`}`
      + `<path d="M0 205H500V211H0Z" fill="#2a3a63"/><path d="${range(9, (i) => `M${22 + i * 57} 211h8v25h-8z`)}" fill="#1b2747"/>`
      + `</g><rect x=".5" y=".5" width="499" height="235" rx="14" fill="none" stroke="${s.border === c.body ? '#0c1430' : s.border}"/>`;
  },
};
