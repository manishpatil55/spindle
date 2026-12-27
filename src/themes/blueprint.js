import { n, range } from '../sheet.js';

/** How far the arm turns to put the needle this far from the middle of the record. */
const REACH = Math.hypot(114, 58), ARM = 118.8;
const swing = (radius) => ((Math.atan2(58, -114) - Math.acos((REACH ** 2 + ARM ** 2 - radius ** 2) / (2 * REACH * ARM))) * 180) / Math.PI;

export default {
  name: 'Blueprint', group: 'Paper', size: [500, 306],
  about: 'A drawing of your record player, with the song measured to scale.',
  draw(s) {
    const lit = s.on('#1d4a8f'), ink = '#eaf2ff', body = s.bare ? 'none' : '#1d4a8f', from = 40, wide = 420;
    const line = (d, w = 1.2, extra = '') => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" ${extra}/>`, arrow = (x, way) => `M${x} 262l${way * 9} -3.500v7z`;
    // The arm is drawn as two lines: a wide one, and one in the colour of the paper on top of it. It moves in with the song.
    const paper = '#1d4a8f', bend = 'M0 0H36C56 0 60 -9.500 79 -9.500C92 -9.500 98 -8 107 -5.800', place = s.resting ? `transform="rotate(${n(swing(82))})"` : s.along((share) => `transform:rotate(${n(swing(62 - 28 * share), 2)}deg)`, 8);
    const tonearm = `<g transform="translate(246 66)"><g ${place}><g transform="scale(.9)" fill="${paper}" stroke="${ink}" stroke-width="1.600"><path d="M-22 -2.500H0V2.500H-22Z"/><rect x="-36" y="-8" width="17" height="16" rx="1.500"/><path d="${bend}" fill="none" stroke-width="6"/><path d="${bend}" fill="none" stroke="${paper}" stroke-width="3"/><path transform="translate(107 -5.800) rotate(13)" d="M-2 -5.500H20L26 -2.500V3L20 5.500H-2Z"/></g></g><circle r="4.500" fill="${paper}" stroke="${ink}" stroke-width="1.500"/></g>`;
    return `<rect x=".5" y=".5" width="499" height="305" rx="4" fill="${body}" stroke="${s.border === s.c.body ? '#1d4a8f' : s.border}"/><pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="${range(4, (i) => `M${(i + 1) * 10} 0V50M0 ${(i + 1) * 10}H50`)}" stroke="${ink}" stroke-opacity=".07" fill="none"/><path d="M0 0H50M0 0V50" stroke="${ink}" stroke-opacity=".17" fill="none"/></pattern><rect width="500" height="306" fill="url(#grid)"/>`
      + line('M12 12H488V294H12Z', 1.8)
      + line('M40 34H286V214H40Z', 1.8) + line('M46 40H280V208H46Z', 0.8)
      + `<g fill="none" stroke="${ink}">${[72, 68, 60, 52, 44, 36, 25].map((r, i) => `<circle cx="132" cy="124" r="${r}" stroke-width="${i && i < 6 ? 0.6 : 1.5}"/>`).join('')}<circle cx="132" cy="124" r="3"/><circle cx="132" cy="124" r="75" stroke-width="2.500" stroke-dasharray="1.500 2.427"/><circle cx="132" cy="124" r="78" stroke-width="1.500"/><circle cx="246" cy="66" r="19" stroke-width=".8"/><circle cx="246" cy="66" r="14" stroke-width="1.500"/><circle cx="60" cy="194" r="5" stroke-width="1.500"/><circle cx="256" cy="184" r="10" stroke-width="1.500"/><path d="M256 174V184" stroke-width="1.500"/></g>${tonearm}`
      + line('M46 124H222M132 41V207', 0.8, 'stroke-dasharray="14 4 3 4" stroke-opacity=".75"')
      + line('M185 177L198 191', 0.9) + s.text('33⅓', 'hand', 19, 200, 203, { fill: ink })
      + `<g transform="translate(132 124)"><path d="M0 0V-68" stroke="${lit.accent}" stroke-width="1.500" ${s.spin(1.8)}/></g>`
      + (s.resting ? '' : line(`M${from} 222V274M${from + wide} 222V274`, 0.9)
      + line(`M${from} 262H${from + wide}`, 0.9, 'stroke-opacity=".5"') + `<path d="${arrow(from, 1)}${arrow(from + wide, -1)}" fill="${ink}"/>`
      + `<g transform="translate(${from} 0)"><rect y="260.500" width="${wide}" height="3" fill="${lit.accent}" ${s.along((share) => `transform:scaleX(${n(share, 4)})`)}/></g>`
      + `<g ${s.along((share) => `transform:translateX(${n(wide * share)}px)`)}><path d="M${from} 238V270" stroke="${lit.accent}" stroke-width="1.500"/></g>`)
      + (s.playing ? s.clock('hand', 23, from + 2, 287, { fill: ink }) : s.text(s.status, 'hand', 23, from + 2, 287, { fill: ink })) + s.text(s.total, 'hand', 23, from + wide - 2, 287, { fill: ink, anchor: 'end' })
      + line('M304 34H460V214H304ZM304 124H460M304 170H460', 1.5)
      + s.wrap(s.title, 'hand', 29, 138, 3).map((words, i) => s.text(words, 'hand', 29, 313, 62 + i * 25, { fill: ink })).join('')
      + s.text(s.artist, 'hand', 24, 313, 153, { room: 138, fill: ink })
      + s.logo(316, 180, 24, ink) + s.text('Scale 1:1', 'hand', 22, 450, 199, { fill: ink, anchor: 'end' });
  },
};
