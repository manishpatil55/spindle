import { glow } from '../glow.js';
import { n } from '../sheet.js';

const LEFT = 24, WIDE = 252, MID = 354;

export default {
  name: 'One UI', group: 'Android style', size: [300, 408],
  about: 'The lock screen player of a Samsung Galaxy: a large cover, and light in its colours rising from the line as the song plays.',
  draw(s) {
    const { c, art } = glow(s, { round: 26, left: 0, below: 0.7, all: 0.24 }), whole = s.playing && !s.length;
    const colours = [s.c.pop, c.line, s.c.second === s.c.ink ? c.line : s.c.second];
    // Hills of light, each following its own part of the sound.
    const hills = Array.from({ length: 9 }, (_, i) => {
      const x = LEFT + 6 + i * 30 + s.dice.between(-6, 6), w = s.dice.between(26, 44), h = s.dice.between(13, 24);
      const hill = `M${n(-w, 0)} 0C${n(-w * 0.45, 0)} 0 ${n(-w * 0.4, 0)} ${n(-h)} 0 ${n(-h)}S${n(w * 0.45, 0)} 0 ${n(w, 0)} 0Z`;
      return `<g transform="translate(${n(x)})"><path d="${hill}" fill="url(#hill${i % 3})" ${s.pulse((level) => `transform:scaleY(${n(0.12 + 0.95 * level)})`, { band: (i * 5) % 16, beats: 2, rest: 0.2 })}/></g>`;
    }).join('');
    const fades = colours.map((colour, i) => `<linearGradient id="hill${i}" x2="0" y2="1"><stop stop-color="${colour}" stop-opacity=".95"/><stop offset="1" stop-color="${colour}" stop-opacity=".35"/></linearGradient>`).join('');
    const line = `<rect x="${LEFT}" y="-1.500" width="${WIDE}" height="3" rx="1.500" fill="${c.ink}"/>`, heard = `${hills}${line}`;
    return art + fades
      + s.cover(LEFT, 24, WIDE, 8)
      + s.text(s.title, 'strong', 18, 150, 308, { room: WIDE, fill: c.ink, anchor: 'middle' }) + s.text(s.artist, 'system', 14, 150, 329, { room: WIDE, fill: c.soft, anchor: 'middle' })
      + `<g transform="translate(0 ${MID})"><rect x="${LEFT}" y="-1.500" width="${WIDE}" height="3" rx="1.500" fill="${c.ink}" fill-opacity=".3"/>`
      + (whole ? heard : s.resting ? '' : s.reveal(LEFT, -26, WIDE, 28, heard) + `<g transform="translate(${LEFT})"><g ${s.along((share) => `transform:translateX(${n(WIDE * share)}px)`)}><circle r="6.500" fill="${c.ink}"/><circle r="3.500" fill="${s.c.pop}"/></g></g>`) + '</g>'
      + s.logo(138, MID + 18, 24, c.ink)
      + (s.playing
        ? s.clock('system', 12, LEFT, MID + 26, { fill: c.soft }) + s.text(s.total, 'system', 12, LEFT + WIDE, MID + 26, { fill: c.soft, anchor: 'end' })
        : s.text(s.brief, 'system', 12, LEFT, MID + 26, { room: 100, fill: c.soft }) + (s.resting ? '' : s.text(s.total, 'system', 12, LEFT + WIDE, MID + 26, { fill: c.soft, anchor: 'end' })));
  },
};
