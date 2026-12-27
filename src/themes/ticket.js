import { mix, shade } from '../palette.js';
import { n, range } from '../sheet.js';

const TEAR = 372;

export default {
  name: 'Ticket stub', group: 'Paper', size: [500, 186],
  about: 'Admit one, printed on cream paper with a stub in the colour of the cover. The barcode is read bar by bar while the song plays.',
  draw(s) {
    const { c } = s, paper = mix('#fbf3e2', c.pop, 0.07), print = s.on(paper, 'light'), ink = mix(print.ink, '#1c1613', 0.6), { size, lines } = s.fit(s.title, 'black', 216, [32, 27, 23, 19], 2);
    const shape = `M12 .5H${TEAR - 12}A12 12 0 0 0 ${TEAR + 12} .5H488A11.500 11.500 0 0 1 499.500 12V174A11.500 11.500 0 0 1 488 185.500H${TEAR + 12}A12 12 0 0 0 ${TEAR - 12} 185.500H12A11.500 11.500 0 0 1 .5 174V12A11.500 11.500 0 0 1 12 .5Z`;
    let x = 150, bars = '';
    while (x < 350) {
      const wide = s.dice.pick([1.5, 1.5, 3, 4.5]), share = (x - 150) / 202;
      if (x + wide > 352) break;
      bars += `<rect x="${n(x)}" y="122" width="${wide}" height="44" fill="${ink}" ${s.when(share, 'fill-opacity:.2', 'fill-opacity:1', 0.2)}/>`;
      x += wide + s.dice.pick([1.5, 1.5, 3, 3]);
    }
    // The fine waves of a banknote, so that nobody copies the ticket.
    const waves = range(13, (i) => `<path d="M-10 ${n(6 + i * 14.500)}${range(9, () => 'q15 -13 30 0t30 0')}"/><path d="M-10 ${n(6 + i * 14.500)}${range(9, () => 'q15 13 30 0t30 0')}"/>`);
    return `<clipPath id="cut"><path d="${shape}"/></clipPath><linearGradient id="fold"><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset=".742" stop-color="#000" stop-opacity=".13"/><stop offset=".746" stop-color="#fff" stop-opacity=".22"/><stop offset=".84" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="sheet" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient>`
      + `<g clip-path="url(#cut)"><rect width="${TEAR}" height="186" fill="${paper}"/><rect x="${TEAR}" width="130" height="186" fill="${c.pop}"/><g fill="none" stroke="${print.accent}" stroke-opacity=".13" stroke-width=".7">${waves}</g><g fill="none" stroke="${c.on_pop}" stroke-opacity=".09" stroke-width=".7" transform="translate(${TEAR} 0)">${waves}</g><rect width="500" height="186" fill="url(#fold)"/><rect width="500" height="186" fill="url(#sheet)"/></g>`
      + `<path d="${shape}" fill="none" stroke="${s.edge || shade(paper, -0.14)}"/><path d="M${TEAR} 20V168" stroke="${mix(paper, '#000000', 0.55)}" stroke-width="3" stroke-linecap="round" stroke-dasharray=".01 7.400"/>`
      + s.cover(20, 20, 104)
      + s.logo(20, 142, 24, ink)
      + lines.map((line, i) => s.text(line, 'black', size, 141, 20 + size * 0.78 + i * size * 1.02, { fill: ink })).join('')
      + s.text(s.artist, 'medium', 15, 142, 20 + size * 0.78 + (lines.length - 1) * size * 1.02 + 22, { room: 210, fill: print.accent })
      + s.text('Doors open now', 'narrow', 13, 56, 158, { fill: ink })
      + bars
      + `<g transform="translate(${TEAR + 40} 93) rotate(-90)">${s.text('ADMIT ONE', 'black', 21, 0, 0, { fill: c.on_pop, anchor: 'middle' })}</g>`
      + `<g transform="translate(${TEAR + 77} 93) rotate(-90)">${s.playing ? s.clock('bold', 30, 0, 0, { fill: c.on_pop, anchor: 'middle' }) : s.text(s.brief || 'Any time', 'bold', 22, 0, 0, { room: 156, fill: c.on_pop, anchor: 'middle' })}</g>`
      + `<g transform="translate(${TEAR + 104} 93) rotate(-90)">${s.text(s.total && `Runs ${s.total}`, 'narrow', 13, 0, 0, { fill: c.on_pop, anchor: 'middle' })}</g>`;
  },
};
