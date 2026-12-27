import { hues, mix } from '../palette.js';
import { n, range } from '../sheet.js';

const LEFT = 20, INFO = 158, RIGHT = 460, SIZE = 15, CELLS = 18;

export default {
  name: 'Terminal', group: 'Computers', size: [480, 226],
  about: 'One command, and the song answers the way a shell shows off its computer: the cover, the facts and a row of its colours.',
  draw(s) {
    const { c } = s, wide = s.wide('0', 'code', SIZE), command = 'spindle now', name = (words, y) => s.text(words, 'code', SIZE, INFO, y, { fill: mix(c.accent, c.body, 0.1) }), from = INFO + wide * 8, room = RIGHT - from;
    // The command is typed, then the answer comes line by line. Someone who only sees the first moment still sees the cover.
    s.css('@keyframes appear{0%{opacity:0}100%{opacity:1}}');
    s.css('@keyframes type{0%{clip-path:inset(0 100% 0 0)}100%{clip-path:inset(0 0 0 0)}}');
    const show = (i, art) => `<g style="animation:appear .01s ${n(0.42 + i * 0.06)}s backwards">${art}</g>`;
    const rows = [['artist', s.artist], ...(s.album ? [['album', s.album]] : [])], y = (i) => 100 + i * 23, time = y(rows.length);
    const clock = s.playing ? s.clock('code', SIZE, from, time, { fill: c.ink }) : s.text(s.status || 'no song', 'code', SIZE, from, time, { room, fill: c.ink });
    const start = from + s.clockWidth('code', SIZE) + wide, end = RIGHT - (s.total ? wide * (s.total.length + 1) : 0), cell = (end - start) / CELLS;
    const bar = s.playing && s.length ? range(CELLS, (i) => `<rect x="${n(start + i * cell)}" y="${time - 11}" width="${n(cell - 1.5)}" height="13" ${s.when((i + 0.5) / CELLS, `fill:${c.ink};fill-opacity:.17`, `fill:${c.accent};fill-opacity:1`, 0.1)}/>`) + s.text(s.total, 'code', SIZE, RIGHT, time, { fill: c.soft, anchor: 'end' }) : '';
    const ground = s.chosen || c.body, tones = [...hues(s.art, ground, 5, 1.6), c.soft, c.ink];
    const blocks = tones.map((colour, i) => `<rect x="${INFO + i * 24}" y="${time + 14}" width="24" height="12" fill="${colour}" ${s.pulse((level) => `opacity:${n(0.55 + 0.45 * level)}`, { band: i * 2, rest: 1 })}/>`).join('');
    return s.body({ round: 10 })
      + s.text('$', 'code', SIZE, LEFT, 34, { fill: c.accent }) + `<g style="animation:type .35s steps(${command.length}) backwards">${s.text(command, 'code', SIZE, LEFT + wide * 2, 34)}</g>`
      + s.cover(LEFT, 52, 120)
      + show(0, s.text(s.title, 'code', 18, INFO, 68, { room: RIGHT - INFO, fill: c.ink })) + show(1, `<path d="M${INFO} 78.500H${RIGHT}" stroke="${c.ink}" stroke-opacity=".28" stroke-dasharray="${n(wide - 3)} 3"/>`)
      + rows.map(([label, words], i) => show(i + 2, name(label, y(i)) + s.text(words, 'code', SIZE, from, y(i), { room, fill: c.ink }))).join('')
      + show(rows.length + 2, name('time', time) + clock + bar) + show(rows.length + 3, blocks)
      + show(rows.length + 4, s.text('$', 'code', SIZE, LEFT, 204, { fill: c.accent }) + `<rect x="${n(LEFT + wide * 2)}" y="190" width="${n(wide)}" height="18" fill="${c.ink}" ${s.loop('0%,50%{opacity:1}50.1%,100%{opacity:0}', 1.1, { ease: 'linear' })}/>`)
      + s.logo(438, 16, 24, c.ink);
  },
};
