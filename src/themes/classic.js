import { mix } from '../palette.js';
import { range } from '../sheet.js';

const GREY = '#c3c3c3';
/** The raised and sunken edges of an old desktop. */
const edge = (x, y, w, h, [a, b, c, d]) => `<path d="M${x} ${y + h}V${y}H${x + w}V${y + 1}H${x + 1}V${y + h}Z" fill="${a}"/><path d="M${x + w} ${y}V${y + h}H${x}V${y + h - 1}H${x + w - 1}V${y}Z" fill="${b}"/><path d="M${x + 1} ${y + h - 1}V${y + 1}H${x + w - 1}V${y + 2}H${x + 2}V${y + h - 1}Z" fill="${c}"/><path d="M${x + w - 1} ${y + 1}V${y + h - 1}H${x + 1}V${y + h - 2}H${x + w - 2}V${y + 1}Z" fill="${d}"/>`;
const up = ['#fff', '#000', '#dfdfdf', '#808080'], down = ['#808080', '#fff', '#000', '#dfdfdf'];
const box = (x, y, w, h, fill, side) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>${edge(x, y, w, h, side)}`;

export default {
  name: 'Startup sound', group: 'Computers', size: [380, 202],
  about: 'A grey window from the late nineties, progress blocks and all.',
  draw(s) {
    const { c } = s, blocks = 25, night = '#0b0f0b', green = '#59f07a';
    const buttons = [['M4 10H10V12H4Z'], ['M3 2H13V11H3ZM4 4V10H12V4Z'], ['M4 3H6L8 5L10 3H12L9 6.500L12 10H10L8 8L6 10H4L7 6.500Z']];
    return `<g shape-rendering="crispEdges">${box(0, 0, 380, 202, GREY, up)}${s.border !== c.body && !s.bare ? `<rect x="1" y="1" width="378" height="200" fill="none" stroke="${s.border}" stroke-width="2"/>` : ''}`
      + `<linearGradient id="bar"><stop stop-color="${mix(s.on('#ffffff', 'light').accent, '#000000', 0.25)}"/><stop offset="1" stop-color="${c.pop}"/></linearGradient><rect x="4" y="4" width="372" height="22" fill="url(#bar)"/>`
      + buttons.map(([d], i) => box(320 + i * 18 + (i === 2 ? 2 : 0), 7, 16, 16, GREY, up) + `<path fill-rule="evenodd" transform="translate(${320 + i * 18 + (i === 2 ? 2 : 0)} ${8})" d="${d}"/>`).join('') + '</g>'
      + s.text(`${s.title} - Music`, 'bold', 13, 11, 19.5, { room: 290, fill: '#fff' })
      + `<g shape-rendering="crispEdges">${box(14, 38, 104, 104, '#808080', down)}${box(130, 38, 236, 104, night, down)}</g>` + s.cover(16, 40, 100) + s.logo(328, 50, 24, '#fff')
      + s.text(s.title, 'crt', 27, 142, 66, { room: 172, fill: green }) + s.text(s.artist, 'crt', 19, 142, 87, { room: 172, fill: green })
      + s.time('crt', 19, 142, 130, { fill: green, room: 212 })
      + (s.resting ? '' : `<g shape-rendering="crispEdges">${box(14, 154, 352, 22, '#fff', down)}${range(blocks, (i) => `<rect x="${18 + i * 13.8}" y="158" width="11.500" height="14" ${s.when(i / blocks, `fill:${GREY};fill-opacity:0`, `fill:${s.on('#ffffff', 'light').accent};fill-opacity:1`, 0.05)}/>`)}</g>`)
      + s.text({ playing: 'Playing', paused: 'Paused', last: s.status, off: 'Ready' }[s.now.state], 'medium', 12, 16, 191, { fill: '#000' }) + s.text(s.album, 'medium', 12, 364, 191, { fill: '#000', anchor: 'end', room: 200 });
  },
};
