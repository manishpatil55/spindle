import { metal } from '../hifi.js';
import { mix, shade } from '../palette.js';
import { n } from '../sheet.js';

const TOP = 80, BURN = 132; // the wax when the song starts, and how much of it the song burns
const DRIPS = [[0.05, 102, 74, 4.5], [0.17, 143, 62, 5], [0.3, 113, 50, 4], [0.44, 149, 48, 4.5], [0.56, 106, 34, 5], [0.7, 138, 22, 4]];
const FLAME = 'M0 5C-9 5-13-3-11.500-12C-9.500-23-1-29 1-45C4-32 12.500-23 12.500-11C12.500-2 8 5 0 5Z';

/** Marks on the wax: every minute, or as many minutes as leave room for the numbers. */
function marks(seconds) {
  const step = [1, 2, 5, 10, 15, 30, 60].find((minutes) => (minutes * 60 / seconds) * BURN >= 20) || 120, all = [];
  for (let minute = step; minute * 60 < seconds * 0.98; minute += step) all.push([minute, TOP + (minute * 60 / seconds) * BURN]);
  return all;
}

export default {
  name: 'Candle', group: 'Places', size: [250, 350],
  about: 'A candle clock: the flame burns past a mark for every minute and reaches the holder as the song ends.',
  draw(s) {
    const c = s.mode === 'light' ? s.on(null) : s.c, lit = s.playing, share = s.shown ? 1 : 0; // the last song burned its candle down
    const at = (place, steps) => (s.resting ? `style="${place(share)}"` : s.along(place, steps));
    const wall = mix(shade(c.body, -0.07), '#1c0f0a', 0.35), table = mix(wall, '#6b3a1e', lit ? 0.55 : 0.3);
    const wax = mix(c.pop, '#fff0d8', 0.42), dark = shade(wax, -0.13), melt = mix(wax, '#fff0c8', lit ? 0.65 : 0.25), ink = shade(wax, -0.36);
    const label = '#f3e4c4', print = s.on(label), art = mix(c.pop, '#2a1710', 0.12);
    const down = at((p) => `transform:translateY(${n(BURN * p)}px)`), up = at((p) => `transform:translateY(${n(-BURN * p)}px)`);

    // Until its time comes a drip waits above the rim, where it cannot be seen.
    const drip = ([born, x, long, wide]) => `<g ${at((p) => `transform:translateY(${n(p < born ? -long - 12 - BURN * (born - p) : -(long + 12) * Math.max(1 - (p - born) / 0.09, 0))}px)`, [born, born + 0.09])}><path transform="translate(${x} ${n(TOP + BURN * born)})" d="M${-wide} -8C${-wide} ${long * 0.5} ${n(-wide * 0.55)} ${long * 0.6} ${n(-wide * 0.6)} ${long - 12}C${n(-wide * 1.15)} ${long - 4} ${-wide} ${long} 0 ${long}S${n(wide * 1.15)} ${long - 4} ${n(wide * 0.6)} ${long - 12}C${n(wide * 0.55)} ${long * 0.6} ${wide} ${long * 0.5} ${wide} -8Z"/></g>`;
    const rings = s.length ? marks(s.length).map(([minute, y]) => `<path d="M100 ${n(y - 3)}Q125 ${n(y + 5)} 150 ${n(y - 3)}" fill="none" stroke="${ink}" stroke-opacity=".6"/>${s.text(String(minute), 'serif', 13, 127, y - 3, { fill: ink, anchor: 'middle' })}`).join('') : '';
    const candle = `<g clip-path="url(#cup)"><g ${down}><g clip-path="url(#rim)"><g ${up}><path d="M100 60H150V240H100Z" fill="${wax}"/><path d="M100 60H150V240H100Z" fill="url(#roll)"/>${rings}</g>`
      + (lit ? `<path d="M100 78H150V150H100Z" fill="url(#warm)"/>` : '')
      + `<g ${up}><g fill="${dark}" transform="translate(1.500 1.500)">${DRIPS.map(drip).join('')}</g><g fill="${mix(wax, melt, 0.45)}">${DRIPS.map(drip).join('')}</g></g></g>`
      + `<ellipse cx="125" cy="${TOP}" rx="25" ry="6" fill="${melt}"/><ellipse cx="125" cy="${TOP + 0.6}" rx="18" ry="3.600" fill="${lit ? '#ffe9a6' : dark}"/></g></g>`;

    const halo = lit ? `<g ${down}><g transform="translate(125 48)"><g ${s.pulse((level) => `transform:scale(${n(0.92 + 0.14 * level)})`, { band: 'level' })}><circle r="150" fill="url(#shine)"/><circle r="46" fill="url(#shine)"/></g></g></g>` : '';
    const paper = lit ? `<g ${down}><g mask="url(#near)"><g ${up}><rect width="250" height="246" fill="url(#sprig)"/></g></g></g>` : '<rect width="250" height="246" fill="url(#sprig)" opacity=".16"/>';
    const tip = TOP - 14, room = tip + BURN * (s.resting ? share : s.part) - 12;
    const smoke = `<g transform="translate(126 ${tip}) scale(${n(Math.min(room / 176, 1))})"><path d="M0 0C-9 -20 11 -34 5 -58C0 -80 -22 -88 -14 -116C-8 -138 24 -138 25 -118C26 -102 4 -101 5 -117C7 -142 36 -146 32 -176" fill="none" stroke="url(#wisp)" stroke-width="3.200" stroke-linecap="round"/><path d="M0 -4C-4 -22 16 -38 9 -62C5 -80 -10 -90 -7 -108" fill="none" stroke="url(#wisp)" stroke-width="1.400" stroke-linecap="round"/></g>`;
    const flame = `<g transform="translate(126 ${tip})"><g ${s.loop('0%{transform:skewX(-3deg)}35%{transform:skewX(4deg)}70%{transform:skewX(-1deg)}100%{transform:skewX(3deg)}', s.beat * 3, { back: true })}>`
      + `<path fill="#ff9a2e" d="${FLAME}" ${s.pulse((level) => `transform:scale(${n(1.06 - 0.12 * level)},${n(0.8 + 0.34 * level)})`)}/><path fill="#ffe487" d="M0 4C-6 4-8.500-2-7.500-8C-6-16 0-19 1-30C3-20 8.500-15 8.500-7C8.500-1 5 4 0 4Z" ${s.pulse((level) => `transform:scale(1,${n(0.82 + 0.3 * level)})`, { band: 'mid' })}/><path fill="#fffbe6" d="M0 2C-3.500 2-5-2-4-6C-3-10 0-12 .500-16C2-11 5-9 5-5C5-1 3 2 0 2Z"/></g></g>`;
    const wick = `<path d="M125 ${TOP + 1}C124 ${TOP - 5} 124.500 ${TOP - 9} 126.500 ${tip - (s.shown ? 0 : 4)}" fill="none" stroke="${s.shown ? '#2b1a14' : '#efe2c8'}" stroke-width="2.600" stroke-linecap="round"/>${s.shown && !lit ? `<circle cx="126.500" cy="${tip}" r="1.800" fill="#ff7a3a"/>` : ''}`;

    const [brass, brassFill] = metal(s, [0, 0, 1, 0], ['#8a5b22', '#f3d590', '#b98436', '#6e4517']);
    const stick = `${brass}<circle cx="203" cy="240" r="11" fill="none" stroke="#a3732c" stroke-width="5.500"/><path d="M192.500 237A11 11 0 0 1 212 234" fill="none" stroke="#efcb7d" stroke-width="2"/>`
      + `<path d="M55 238C58 254 78 260 94 260H156C172 260 192 254 195 238Z" fill="${brassFill}"/><ellipse cx="125" cy="238" rx="70" ry="7" fill="#e9c272"/><ellipse cx="125" cy="238.600" rx="65" ry="5" fill="#7a4f1d"/>`;
    const cup = `<path d="M95 224H155L151 241Q125 246 99 241Z" fill="${brassFill}"/><rect x="92" y="220" width="66" height="6" rx="3" fill="${brassFill}"/><path d="M95 221.500H154" stroke="#fff2cc" stroke-opacity=".7" stroke-linecap="round"/>`;
    const spilt = `<g transform="translate(106 221)" fill="${mix(wax, melt, 0.45)}"><path d="M-8 0H9C9 5 5 6 4.500 12C4 17 -2 17 -2.500 12C-3 6 -8 6 -8 0Z" ${at((p) => `transform:scale(1,${n(Math.min(Math.max((p - 0.5) / 0.12, 0), 1))})`, [0.5, 0.62])}/></g>`;

    const matches = [0, 1, 2, 3, 4].map((i) => `<path d="M190 ${283 + i * 10.6}H211" stroke="#e8c994" stroke-width="4.500"/><ellipse cx="212" cy="${283 + i * 10.6}" rx="5" ry="3.800" fill="${art}"/>`).join('');
    const box = `<path d="M22 340H232L224 334H26Z" fill="#000" fill-opacity=".35"/><rect x="180" y="272" width="44" height="64" rx="2" fill="#4a3322"/><rect x="180" y="275" width="41" height="58" fill="#2c1c13"/>${matches}<path d="M190 272H195V336H190Z" fill="#000" fill-opacity=".25"/>`
      + `<path d="M26 270H190V338H26Z" fill="${art}"/><path d="M26 270H190V274H26Z" fill="#3a241a"/><rect x="31.500" y="279.500" width="153" height="53" fill="${label}"/><rect x="34" y="282" width="148" height="48" fill="none" stroke="${art}"/>`
      + s.text(s.title, 'serif', 20, 108, 298, { room: 138, fill: print.ink, anchor: 'middle' }) + s.text(s.artist, 'narrow', 12, 108, 313.5, { room: 138, fill: print.ink, anchor: 'middle' })
      + s.time('narrow', 11, 108, 326, { room: 138, fill: print.soft, anchor: 'middle' });

    return `<clipPath id="scene"><rect x="1" y="1" width="248" height="348" rx="14"/></clipPath><clipPath id="cup"><path d="M40 0H210V224H40Z"/></clipPath><clipPath id="rim"><path d="M60 ${TOP}H190V400H60Z"/></clipPath>`
      + `<linearGradient id="warm" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffdf94" stop-opacity=".85"/><stop offset="1" stop-color="#ffc766" stop-opacity="0"/></linearGradient><linearGradient id="wisp" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="-176"><stop stop-color="#efe8e4" stop-opacity=".75"/><stop offset="1" stop-color="#efe8e4" stop-opacity="0"/></linearGradient>`
      + `<linearGradient id="roll"><stop stop-color="#fff" stop-opacity=".1"/><stop offset=".25" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="${dark}" stop-opacity="0"/><stop offset="1" stop-color="${shade(dark, -0.1)}"/></linearGradient><radialGradient id="shine"><stop stop-color="#ffc061" stop-opacity=".5"/><stop offset=".3" stop-color="#ffa03c" stop-opacity=".24"/><stop offset=".65" stop-color="#ff8c2e" stop-opacity=".07"/><stop offset="1" stop-color="#ff8c2e" stop-opacity="0"/></radialGradient><radialGradient id="fall"><stop stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="near" maskUnits="userSpaceOnUse" x="-40" y="-120" width="330" height="340"><circle cx="125" cy="48" r="165" fill="url(#fall)"/></mask>`
      + `<pattern id="sprig" width="28" height="36" patternUnits="userSpaceOnUse"><g fill="none" stroke="${mix(c.pop, '#ffd9a0', 0.55)}" stroke-width="1.300" stroke-linecap="round"><path id="twig" d="M7 16V5M7 12C3 12 2 9 2 7C5 7 7 9 7 12C11 12 12 9 12 7C9 7 7 9 7 12"/><use href="#twig" x="14" y="18"/></g></pattern>`
      + `<rect x=".5" y=".5" width="249" height="349" rx="14" fill="${s.bare ? 'none' : wall}" stroke="${s.border === s.c.body ? wall : s.border}"/>`
      + (s.bare ? '' : `<g clip-path="url(#scene)">${paper}${halo}<path d="M0 246H250V350H0Z" fill="${table}"/>${lit ? '<ellipse cx="125" cy="262" rx="140" ry="34" fill="url(#shine)"/>' : ''}<path d="M0 246H250" stroke="${shade(table, 0.07)}"/><ellipse cx="128" cy="260" rx="62" ry="5" fill="#000" fill-opacity=".35"/></g>`)
      + stick + candle + `<g ${down}>${wick}${lit ? flame : s.shown ? smoke : ''}</g>` + cup + spilt + box + s.logo(s.bare ? 26 : 16, 16, 24, s.bare ? s.c.ink : '#ffffff');
  },
};
