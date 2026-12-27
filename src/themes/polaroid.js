import { shade } from '../palette.js';

export default {
  name: 'Snapshot', group: 'Paper', size: [292, 390],
  about: 'The cover as an instant photo, with the title underlined by hand as it plays.',
  draw(s) {
    const { c } = s, pen = '#25283a', { size, lines } = s.fit(s.title, 'hand', 222, [38, 33, 28], 1), wide = Math.min(Math.max(s.wide(lines[0], 'hand', size), 90), 222), a = 146 - wide / 2, b = wide / 6;
    const by = s.brief ? `${s.artist}, ${s.brief.toLowerCase()}` : s.artist;
    const fit = s.fit(by, 'hand', 190, [25, 22, 19], 1).size, long = Math.min(s.wide(by, 'hand', fit), 190), left = 146 - (38 + long) / 2; // the logo and the artist stand in the middle together
    const under = `M${a} 306C${a + b} 301 ${a + b * 2} 311 ${a + b * 3} 305S${a + b * 5} 301 ${a + wide} 307`;
    return s.body({ round: 14 })
      + `<linearGradient id="card" x2=".25" y2="1"><stop stop-color="#ffffff"/><stop offset=".6" stop-color="#fbfaf7"/><stop offset="1" stop-color="#ebe8e1"/></linearGradient>${[9, 6, 3.5, 1.5].map((far) => `<rect x="${24 - far * 0.4}" y="${24 + far * 0.7}" width="${244 + far * 0.8}" height="${342 + far * 0.5}" rx="${3 + far}" fill="#000" fill-opacity=".09"/>`).join('')}<rect x="24" y="24" width="244" height="342" rx="3" fill="url(#card)"/><path d="M25.500 24.500H266.500" stroke="#fff"/><rect x="36.500" y="36.500" width="219" height="219" rx="5" fill="#d9d6ce"/><path d="M37 254Q37 255.500 40 255.500H252Q255.500 255.500 255.500 252" fill="none" stroke="#fff"/>`
      + s.cover(38, 38, 216)
      + `<linearGradient id="tape" x2=".1" y2="1"><stop stop-color="#fff" stop-opacity=".45"/><stop offset=".3" stop-color="#fff" stop-opacity=".08"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient>${[[shade(c.pop, 0.16), 0.8], ['url(#tape)', 1]].map(([fill, share]) => `<path d="M100 12L190 6L188 10L191.500 14L189.500 18L192.500 22L190.500 26L192 30L102.500 36L104 32L100.500 28L102.500 24L99.500 20L101.500 16Z" fill="${fill}" fill-opacity="${share}"/>`).join('')}`
      + s.text(lines[0], 'hand', size, 146, 294, { fill: pen, anchor: 'middle' })
      + s.trace(under, `stroke="${s.on('#fbfbfa', 'light').accent}" stroke-width="3" stroke-linecap="round"`)
      + s.text(by, 'hand', fit, left + 38, 342, { fill: '#51556b', room: 190 })
      + s.logo(left, 323, 24, pen);
  },
};
