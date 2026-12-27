// The card behind many of the themes: soft lights in the colours of the cover, slowly drifting,
// like the light in Android's own player.
//
// Spotify's design rules forbid what Android does there, which is to stretch the cover itself across
// the card and write over it. They ask for this instead: a background in the colours of the cover.
import { lights, scheme } from './palette.js';
import { n } from './sheet.js';

/**
 * Gives {c, art}: the colours to write in, and the background, already cut to the card's shape.
 * left, below, all   how dark it is under the words: from the left, from below, and all over; 0 to 1
 * middle             or how dark it is in the middle, getting darker to every side, as Android does it
 */
export function glow(s, { round = 24, left = 0.75, below = 0.5, all = 0.12, middle = null, rim = true } = {}) {
  const c = scheme(s.art, s.mode, s.chosen), light = s.mode === 'light', { w, h } = s, box = `x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="${round}"`;
  const stop = (at, colour, opacity) => `<stop offset="${at}" stop-color="${colour}" stop-opacity="${n(opacity)}"/>`;
  const edge = !rim && !s.edge ? '' : `<linearGradient id="rim" x2="1" y2="1">${stop(0, '#fff', light ? 1 : 0.6)}${stop(0.45, '#fff', light ? 0.3 : 0.08)}${stop(1, '#fff', light ? 0.9 : 0.32)}</linearGradient><rect ${box} fill="none" stroke="${s.edge ?? 'url(#rim)'}"/>`;
  if (s.bare) return { c, art: s.edge ? edge : '' };
  const { veil, lights: list } = lights(s.art, s.mode, s.chosen), reach = Math.hypot(w, h);
  // The lights roam slowly and never jump. They go by the clock on the wall, so a fresh drawing
  // carries on where the last one was.
  const drift = (i) => {
    const seconds = 26 + i * 7, far = reach * 0.16, turn = i * 2.4;
    return s.loop(`0%{transform:translate(${n(-far * Math.cos(turn), 0)}px,${n(-far * 0.5 * Math.sin(turn), 0)}px)}100%{transform:translate(${n(far * Math.cos(turn), 0)}px,${n(far * 0.5 * Math.sin(turn), 0)}px)}`, seconds, { back: true, delay: -((s.at_ / 1000) % (seconds * 2)) });
  };
  const lamps = list.map(({ colour, x, y, size }, i) => `<radialGradient id="lamp${i}">${stop(0, colour, 1)}${stop(0.5, colour, 0.8)}${stop(1, colour, 0)}</radialGradient>`
    + `<g ${drift(i)}><g transform="translate(${n(x * w, 0)} ${n(y * h, 0)})"><circle r="${n(reach * (0.24 + 0.38 * size), 0)}" fill="url(#lamp${i})" ${s.pulse((level) => `opacity:${n(0.76 + 0.24 * level)}`, { band: ['mid', 'bass', 'treble', 'level'][i % 4], beats: 4, rest: 0.6 })}/></g></g>`).join('');
  const edges = middle === null ? '' : `<radialGradient id="edges" gradientUnits="userSpaceOnUse" cx="${w / 2}" cy="${h / 2}" r="${n(Math.max(h, w * 0.58))}">${stop(0, veil, middle)}${stop(1, veil, 1)}</radialGradient><rect ${box} fill="url(#edges)"/>`;
  const shade = (id, way, most, until) => (most ? `<linearGradient id="${id}" ${way}>${stop(0, veil, most)}${stop(n(until * 0.55), veil, most * 0.8)}${stop(until, veil, 0)}</linearGradient><rect ${box} fill="url(#${id})"/>` : '');
  return {
    c, art: `<clipPath id="card"><rect ${box}/></clipPath><g clip-path="url(#card)"><rect ${box} fill="${c.base}"/>${lamps}${all ? `<rect ${box} fill="${veil}" fill-opacity="${all}"/>` : ''}${shade('left', '', left, 0.8)}${shade('below', 'x1="0" y1="1" x2="0" y2="0"', below, 0.55)}${edges}</g>${edge}`,
  };
}
