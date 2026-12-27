import { lights, scheme } from '../palette.js';
import { n } from '../sheet.js';

const DISCS = [[330, 32, 58, 21, -46, 30], [46, 134, 46, 27, 58, -24], [246, 146, 32, 17, -64, -16], [150, 8, 22, 23, 44, 20]]; // x, y, size, and how far it drifts in how long

export default {
  name: 'Frosted glass', group: 'Simple', size: [372, 156],
  about: 'Discs in the colours of the cover drift behind a pane of frosted glass: sharp beside it, blurred through it.',
  draw(s) {
    const c = scheme(s.art, s.mode, s.chosen), light = s.mode === 'light', { veil, lights: list } = lights(s.art, s.mode, s.chosen), colours = list.toReversed().map(({ colour }) => colour);
    const colour = (i) => colours[i % colours.length], stop = (at, share) => (id) => `<stop offset="${at}" stop-color="${colour(id)}" stop-opacity="${share}"/>`;
    const soft = [stop(0, 1), stop(0.42, 0.92), stop(0.62, 0.55), stop(0.82, 0.14), stop(1, 0)]; // a disc through frosted glass is a disc without an edge
    const discs = (blurred) => DISCS.map(([x, y, r, seconds, dx, dy], i) => `<g ${s.loop(`0%{transform:translate(${-dx / 2}px,${-dy / 2}px)}100%{transform:translate(${dx / 2}px,${dy / 2}px)}`, seconds, { back: true, delay: -((s.at_ / 1000) % (seconds * 2)) })}><g transform="translate(${x} ${y})"><circle r="${blurred ? n(r * 1.62) : r}" fill="${blurred ? `url(#soft${i})` : colour(i)}" ${s.pulse((level) => `transform:scale(${n(0.94 + 0.12 * level)})`, { band: i * 4, beats: 2 })}/></g></g>`).join('');
    const pane = 'x="16" y="16" width="340" height="124" rx="22"';
    const glass = `<clipPath id="card"><rect x=".5" y=".5" width="371" height="155" rx="28"/></clipPath><clipPath id="pane"><rect ${pane}/></clipPath>${DISCS.map((_, i) => `<radialGradient id="soft${i}">${soft.map((make) => make(i)).join('')}</radialGradient>`).join('')}`
      + `<linearGradient id="rim" x2=".7" y2="1"><stop stop-color="#fff" stop-opacity="${light ? 1 : 0.62}"/><stop offset=".4" stop-color="#fff" stop-opacity="${light ? 0.45 : 0.1}"/><stop offset=".7" stop-color="#fff" stop-opacity="${light ? 0.3 : 0.06}"/><stop offset="1" stop-color="#fff" stop-opacity="${light ? 0.9 : 0.36}"/></linearGradient><linearGradient id="sheen" x2=".25" y2="1"><stop stop-color="#fff" stop-opacity="${light ? 0.5 : 0.13}"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient>`
      + `<g clip-path="url(#card)"><rect width="372" height="156" fill="${veil}"/>${discs(false)}<rect x="16" y="19" width="340" height="126" rx="24" fill="none" stroke="#000" stroke-opacity="${light ? 0.05 : 0.12}" stroke-width="6"/><g clip-path="url(#pane)"><rect ${pane} fill="${veil}"/>${discs(true)}<rect ${pane} fill="${veil}" fill-opacity=".42"/><rect ${pane} fill="url(#sheen)"/></g></g><rect x="16.500" y="16.500" width="339" height="123" rx="21.500" fill="none" stroke="url(#rim)"/>`;
    const track = 'x="142" y="86" width="196" height="4" rx="2"';
    return (s.bare ? '' : glass) + `<rect x=".5" y=".5" width="371" height="155" rx="28" fill="none" stroke="${s.edge || 'none'}"/>`
      + s.cover(30, 30, 96, 8)
      + s.text(s.title, 'strong', 18, 142, 47, { room: 196, fill: c.ink }) + s.text(s.artist, 'system', 14.5, 142, 69, { room: 196, fill: c.soft })
      + (s.resting ? '' : `<rect ${track} fill="${c.ink}" fill-opacity=".25"/><clipPath id="line"><rect ${track}/></clipPath><g clip-path="url(#line)">`
      + (s.playing && !s.length ? `<rect ${track} fill="${c.ink}"/>` : `<g transform="translate(-54 0)"><rect y="86" width="196" height="4" rx="2" fill="${c.ink}" ${s.along((share) => `transform:translateX(${n(196 * share)}px)`)}/></g>`) + '</g>')
      + s.logo(142, 102, 24, c.ink) + s.time('system', 12.5, 338, 119, { anchor: 'end', room: 156, fill: c.soft });
  },
};
