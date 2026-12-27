import { lit } from '../hifi.js';
import { shade } from '../palette.js';
import { n } from '../sheet.js';

const RING = 'M116 206A72 72 0 1 1 115.99 206';

export default {
  name: 'Pocket', group: 'Apple style', size: [232, 384],
  about: 'The click-wheel player, in metal the colour of the record. The song goes once around the wheel.',
  draw(s) {
    const { c } = s, metal = c.pop, light = s.mode === 'light', wheel = light ? '#f4f4f6' : '#1d1d20', mark = light ? '#8a8a91' : '#d6d6dc', on = s.on(wheel);
    const stop = (at, colour, share = 1) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${share}"/>`, screen = '#23262e';
    const box = 'x="1" y="1" width="230" height="382" rx="26"', state = s.now.state;
    const shell = `<linearGradient id="metal" x2="1">${stop(0, shade(metal, -0.16))}${stop(0.05, shade(metal, 0.1))}${stop(0.16, shade(metal, 0.02))}${stop(0.5, metal)}${stop(0.86, shade(metal, 0.03))}${stop(0.96, shade(metal, -0.04))}${stop(1, shade(metal, -0.2))}</linearGradient>`
      + `<linearGradient id="streak" x2="1" y2=".7">${stop(0.18, '#fff', 0)}${stop(0.34, '#fff', 0.17)}${stop(0.4, '#fff', 0.05)}${stop(0.5, '#fff', 0.12)}${stop(0.62, '#fff', 0)}</linearGradient>`
      + `<rect ${box} fill="url(#metal)"/>${lit(s, `<rect ${box}/>`, { top: 0.22, foot: 0.26 })}<rect ${box} fill="url(#streak)"/><rect ${box} fill="none" stroke="${s.edge || shade(metal, -0.2)}"/><rect x="2.500" y="2.500" width="227" height="379" rx="24.500" fill="none" stroke="#fff" stroke-opacity=".28"/>`;
    const glassy = `<linearGradient id="lcd" x2="0" y2="1">${stop(0, '#fdfeff')}${stop(1, '#e0e5ed')}</linearGradient><linearGradient id="glare" x2=".9" y2="1">${stop(0, '#fff', 0.5)}${stop(0.42, '#fff', 0.1)}${stop(0.425, '#fff', 0)}</linearGradient>`
      + `<rect x="17" y="19" width="198" height="156" rx="8" fill="#000" fill-opacity=".3"/><rect x="18" y="20" width="196" height="154" rx="7" fill="#0a0a0c"/><path d="M19 171Q19 173.500 24 173.500H208Q213 173.500 213 171" fill="none" stroke="#fff" stroke-opacity=".3"/><rect x="22" y="24" width="188" height="146" rx="3" fill="url(#lcd)"/>`;
    const dish = `<radialGradient id="dish" gradientUnits="userSpaceOnUse" cx="116" cy="278" r="78">${stop(0.3, shade(wheel, light ? -0.03 : 0.035))}${stop(0.93, wheel)}${stop(1, shade(wheel, light ? -0.1 : -0.06))}</radialGradient><linearGradient id="button" x2=".4" y2="1">${stop(0, shade(metal, -0.12))}${stop(1, shade(metal, 0.1))}</linearGradient>`
      + `<circle cx="116" cy="279.500" r="77" fill="#fff" fill-opacity=".25"/><circle cx="116" cy="277.500" r="77" fill="#000" fill-opacity=".35"/><circle cx="116" cy="278" r="76" fill="url(#dish)"/><path d="${RING}" fill="none" stroke="${mark}" stroke-opacity=".2" stroke-width="3"/>`
      + s.trace(RING, `stroke="${on.accent}" stroke-width="3" stroke-linecap="round"`)
      + `<circle cx="116" cy="278" r="25" fill="#000" fill-opacity=".35"/><circle cx="116" cy="278" r="24" fill="url(#button)"/><circle cx="116" cy="278" r="23.500" fill="none" stroke="#fff" stroke-opacity=".22"/>`;
    return shell + glassy
      + `<path d="M22 27A3 3 0 0 1 25 24H207A3 3 0 0 1 210 27V42H22Z" fill="#cdd5e2"/><path d="M22 42.500H210" stroke="#9aa5b8"/>`
      + (state === 'playing' ? `<path d="M30 28.500L38 33L30 37.500Z" fill="${screen}"/>` : state === 'paused' ? `<path d="M30 28.500H33V37.500H30ZM35 28.500H38V37.500H35Z" fill="${screen}"/>` : '')
      + s.text({ last: 'Last played', off: 'Music' }[state] || 'Now Playing', 'strong', 10.5, 116, 37, { fill: screen, anchor: 'middle' })
      + `<rect x="184" y="29" width="17" height="8" rx="1.500" fill="none" stroke="${screen}"/><path d="M202.500 31.500V34.500" stroke="${screen}" stroke-width="1.500"/><rect x="185.500" y="30.500" width="11" height="5" fill="#3f9b4b"/>`
      + `<path d="M22 43H210V170H22Z" fill="url(#glare)"/>`
      + s.cover(31, 52, 72)
      + s.wrap(s.title, 'strong', 13, 92, 3).map((line, i) => s.text(line, 'strong', 13, 112, 64 + i * 15, { fill: '#16181e' })).join('')
      + s.text(s.artist, 'system', 12, 112, 122, { room: 90, fill: '#565b67' })
      + (s.resting ? '' : `<rect x="31" y="136" width="170" height="8" rx="2" fill="#fff" stroke="#a9b1c0"/><linearGradient id="filled" x2="0" y2="1">${stop(0, '#8ec0f5')}${stop(0.5, '#3a7bd5')}${stop(1, '#5b9be8')}</linearGradient><g transform="translate(32 0)"><rect y="137" width="168" height="6" rx="1" fill="url(#filled)" ${s.along((share) => `transform:scaleX(${n(share, 4)})`)}/></g>`)
      + (s.playing ? s.clock('system', 10.5, 31, 160, { fill: '#33363f' }) + s.text(s.total, 'system', 10.5, 201, 160, { fill: '#33363f', anchor: 'end' }) : s.text(s.status, 'system', 10.5, 31, 160, { room: 170, fill: '#33363f' }))
      + dish + s.logo(104, 219, 24, on.ink);
  },
};
