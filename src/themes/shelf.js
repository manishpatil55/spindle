import { sheen, vinyl } from '../hifi.js';
import { mix, shade } from '../palette.js';
import { ago, clean, diceFor, n, range } from '../sheet.js';

const LEFT = 268, RIGHT = 484, FLOOR = 202, LEAN = 5; // the row of spines, the board they stand on, and the tilt of the first

function short(ms) {
  const minutes = Math.max(Math.floor(ms / 60_000), 1);
  return minutes < 60 ? `${minutes}m` : minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.min(Math.floor(minutes / 1440), 99)}d`;
}

/** The lines of the wood along a board. They belong to the shelf, not to the song, so they never change. */
function grain(x, y, wide, high, colour, seed) {
  const { between } = diceFor(seed), lines = Math.round(high / 3.2);
  return `<g fill="none" stroke="${colour}">${range(lines, (i) => {
    const at = y + ((i + between(0.2, 0.8)) * high) / lines, from = x + between(0, wide * 0.3), to = x + wide - between(0, wide * 0.3), third = (to - from) / 3, sway = () => n(at + between(-1.6, 1.6), 1);
    return `<path d="M${n(from, 0)} ${n(at, 1)}C${n(from + third, 0)} ${sway()} ${n(to - third, 0)} ${sway()} ${n(to, 0)} ${n(at, 1)}" stroke-width="${n(between(0.4, 1.3), 1)}" stroke-opacity="${n(between(0.12, 0.42))}"/>`;
  })}</g>`;
}

export default {
  name: 'Record shelf', group: 'Hi-fi', size: [500, 256], lists: true,
  about: 'The songs you played last, or play most, as records on a shelf. The current one is pulled out and facing you.',
  draw(s) {
    const { c, dice } = s, light = s.mode === 'light', top = s.show === 'top', name = (p) => clean(p.title) || 'Untitled', by = (p) => clean(p.artist) || 'Unknown artist';
    const heading = top ? 'Most played this month' : 'Recently played';
    if (s.plays.length) s.label = `${heading}: ${s.plays.map((p) => `${name(p)} by ${by(p)}`).join('; ')}`;
    const out = s.shown || !s.plays.length ? { title: s.title, artist: s.artist, status: top ? 'Number one' : s.status } : { title: name(s.plays[0]), artist: by(s.plays[0]), status: s.plays[0].playedAt ? `Played ${ago(Math.max(s.at_ - s.plays[0].playedAt, 0))}` : '' };
    const rest = s.plays.map((play, i) => ({ play, rank: i + 1 })).filter(({ play }) => name(play) !== out.title || by(play) !== out.artist).slice(0, 5);

    const wood = mix(light ? '#8f5f3d' : '#5a3828', c.body, light ? 0 : 0.2), edge = shade(wood, 0.07), under = shade(wood, -0.1), back = shade(c.body, light ? -0.1 : -0.075), ink = s.on(wood);
    const second = c.second === c.ink ? shade(c.pop, 0.16) : c.second, cream = '#efe5d2', round = s.id('round'), lamp = s.id('lamp'), fall = s.id('fall'), deep = s.id('deep'), turn = Math.floor(dice.roll() * 6);
    const inks = [c.pop, cream, second, shade(c.pop, -0.17), mix(second, cream, 0.55), shade(second, -0.14)];

    /** One record seen from the side, standing with its lower right corner at 0,0. */
    const spine = ({ play, rank }, wide, tall, colour, kind) => {
      const words = s.on(colour), dark = shade(colour, -0.09), foot = top ? String(rank) : play.playedAt ? short(s.at_ - play.playedAt) : '';
      return `<path d="M${-wide} ${-tall}H0V0H${-wide}Z" fill="${colour}"/>`
        + (kind === 0 ? `<path d="M${-wide} -22H0V0H${-wide}Z" fill="${dark}"/>` : kind === 1 ? `<path d="M${-wide} ${-tall}H0V${7 - tall}H${-wide}ZM${-wide} -22H0V-20H${-wide}Z" fill="${dark}"/>` : `<path d="M${-wide} ${6 - tall}H0M${-wide} ${9 - tall}H0M${-wide} -22H0" stroke="${words.ink}" stroke-opacity=".55"/>`)
        + `<rect x="${-wide}" y="${-tall}" width="${wide}" height="${tall}" fill="url(#${round})"/><path d="M${-wide} ${n(0.6 - tall)}H0" stroke="#fff" stroke-opacity=".5" stroke-width="1.200"/>`
        + `<path d="M${-wide} ${3 - tall}l1.600 5v9ZM0 -4l-1.300 -4v-6Z" fill="#fff" fill-opacity=".28"/>`
        + `<g transform="translate(${n(-wide / 2)} ${14 - tall}) rotate(90)">${s.text(name(play), 'bold', 13, 0, -1.5, { room: tall - 42, fill: words.ink })}${s.text(by(play), 'medium', 10.5, 0, 11, { room: tall - 42, fill: words.ink })}</g>`
        + s.text(foot, 'narrow', 11, -wide / 2, -7, { fill: s.on(kind === 0 ? dark : colour).ink, anchor: 'middle' });
    };
    const sizes = rest.map(() => ({ wide: Math.round(dice.between(30, 35)), tall: Math.round(dice.between(156, 172)) }));
    let row = '', x = LEFT, plain = '';
    /** Records with nothing written on them fill the rest of the shelf. */
    const others = (until) => {
      while (x < until) {
        const wide = Math.min(dice.between(5, 10), until - x), tall = dice.between(150, 171);
        if (wide < 3) { x = until; break; }
        const colour = mix(back, dice.pick(inks), dice.between(0.16, 0.34));
        plain += `<path d="M${n(x)} ${n(FLOOR - tall)}h${n(wide - 0.8)}V${FLOOR}h${n(0.8 - wide)}Z" fill="${colour}"/><rect x="${n(x)}" y="${n(FLOOR - tall)}" width="${n(wide - 0.8)}" height="${n(tall)}" fill="url(#${round})"/>`;
        x += wide;
      }
    };
    let spare = RIGHT - LEFT - sizes.reduce((sum, { wide }) => sum + wide, 0) - (rest.length ? 172 * Math.sin((LEAN * Math.PI) / 180) + 2 : 0);
    rest.forEach((entry, i) => {
      const { wide, tall } = sizes[i], place = (at, art) => { row += `<g transform="translate(${n(at)} ${FLOOR})${i ? '' : ` rotate(${LEAN})`}">${art}</g>`; };
      x += wide;
      place(x, spine(entry, wide, tall, inks[(i + turn) % 6], (i + turn) % 3));
      if (i === 0) x += tall * Math.sin((LEAN * Math.PI) / 180);
      if (i && i < rest.length - 1 && spare > 12) { const from = x; others(x + Math.min(dice.between(6, 14), spare)); spare -= x - from; }
    });
    others(RIGHT);

    const disc = `<g transform="translate(172 118)"><circle cx="3" cy="4" r="82" fill="#000" fill-opacity=".3"/>${vinyl(s, 81, 30)}<g fill="none" stroke="#fff" stroke-opacity=".1">${[73, 61, 48, 39].map((r) => `<circle r="${r}"/>`).join('')}</g>${sheen(s, 31, 79, [[-14, 0.9], [166, 0.9], [38, 0.6]])}<g ${s.playing ? s.spin(1.8) : ''}><circle r="30" fill="${c.pop}"/><circle r="27.500" fill="none" stroke="${c.on_pop}" stroke-opacity=".4"/><path d="M22 -9V9M25 -5V5" stroke="${c.on_pop}" stroke-width="1.500"/></g></g>`;
    const dark = shade(wood, light ? -0.16 : -0.1), pale = shade(wood, 0.12), shine = light ? 0.4 : 0.26, bright = mix(s.on(wood).accent, '#ffffff', 0.2);
    // A strip of light under the top board, as in a listening room.
    const defs = `<clipPath id="case"><rect x="1" y="1" width="498" height="254" rx="10"/></clipPath>`
      + `<linearGradient id="${round}"><stop stop-color="#000" stop-opacity=".34"/><stop offset=".13" stop-color="#fff" stop-opacity=".2"/><stop offset=".36" stop-color="#fff" stop-opacity=".05"/><stop offset=".7" stop-color="#000" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>`
      + `<radialGradient id="${lamp}" cx=".5" cy="0" r="1" gradientTransform="matrix(1 0 0 .95 0 0)"><stop stop-color="#ffe6bd" stop-opacity="${shine}"/><stop offset=".55" stop-color="#ffe6bd" stop-opacity="${n(shine * 0.35)}"/><stop offset="1" stop-color="#ffe6bd" stop-opacity="0"/></radialGradient>`
      + `<linearGradient id="${fall}" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".1"/><stop offset=".3" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>`
      + `<linearGradient id="${deep}"><stop stop-opacity="${light ? 0.16 : 0.5}"/><stop offset=".05" stop-opacity="0"/><stop offset=".95" stop-opacity="0"/><stop offset="1" stop-opacity="${light ? 0.16 : 0.5}"/></linearGradient>`;
    const shelf = s.bare ? '' : `<path d="M12 11H488V204H12Z" fill="${back}"/><path d="M12 11H488V204H12Z" fill="url(#${lamp})"/><path d="M12 11H488V204H12Z" fill="url(#${deep})"/><path d="M40 12.500H460" stroke="#fff3da" stroke-width="2" stroke-opacity="${light ? 0.95 : 0.8}" stroke-linecap="round"/><g clip-path="url(#case)">${grain(0, 1, 500, 10, dark, 'top')}${grain(1, 10, 10, 200, dark, 'side')}<path d="M0 0H500V2H0Z" fill="${pale}" fill-opacity=".7"/></g>`;
    return defs + `<rect x=".5" y=".5" width="499" height="255" rx="10" fill="${s.bare ? 'none' : wood}" stroke="${s.border === c.body ? under : s.border}"/>${shelf}`
      + `<g clip-path="url(#case)"><path d="M${s.bare ? '0 198H500' : '12 198H488'}L500 208H0Z" fill="${under}"/><path d="M0 208H500V256H0Z" fill="${wood}"/>${grain(0, 209, 500, 47, dark, 'front')}<path d="M0 208H500V256H0Z" fill="url(#${fall})"/><path d="M0 208H500V210.500H0Z" fill="${edge}"/></g>`
      + `${plain}${row}<path d="M262 203.500L280 201H486V203.500Z" fill="#000" fill-opacity=".4"/>${disc}<path d="M192 35L199 43V207H27L20 204Z" fill="#000" fill-opacity=".4"/>${s.cover(20, 32, 172)}`
      + (s.shown && !s.resting ? s.trace('M0 209.250H500', `stroke="${bright}" stroke-opacity=".28" stroke-width="7"`) + s.trace('M0 209.250H500', `stroke="${bright}" stroke-width="2.500"`) : '')
      + s.text(out.title, 'bold', 16, 20, 231, { room: 250, fill: ink.ink }) + s.text(out.artist, 'medium', 12.5, 20, 246, { room: 250, fill: ink.soft })
      + s.text(heading, 'medium', 12.5, 448, 231, { fill: ink.ink, anchor: 'end' })
      + (s.playing ? s.time('medium', 12, 448, 246, { fill: ink.soft, anchor: 'end' }) : s.text(out.status, 'medium', 12, 448, 246, { fill: ink.soft, anchor: 'end' }))
      + s.logo(462, 220, 24, ink.ink);
  },
};
