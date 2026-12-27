// Colours for a widget, taken from the cover, and always readable.
import { createHash } from 'node:crypto';
import { pixels } from './picture.js';

const PLAIN = [{ share: 1, l: 0.72, c: 0.014, h: 20 }], GROUND = '#191414'; // without a cover: the background Spotify's design rules name
const kept = new Map();

/** WCAG contrast ratio between two hex colours, from 1 to 21. */
export function contrast(one, other) {
  const [dark, light] = [luminance(rgb(one)), luminance(rgb(other))].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
}

/** The same colour, lighter (by > 0) or darker (by < 0). */
export function shade(colour, by) {
  const { l, c, h } = toLch(rgb(colour));
  return hex(clamp(l + by), c, h);
}

/** A colour between two others. */
export function mix(one, other, share) {
  const a = rgb(one), b = rgb(other);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * share).toString(16).padStart(2, '0')).join('');
}

/**
 * body    what the widget is made of
 * ink     main words                         soft   quieter words
 * accent  the cover's strongest colour, made readable on the body
 * second  another of its colours, also readable on the body
 * pop     the strongest colour as it is      on_pop words on top of pop
 */
export function fromCover(cover, mode = 'dark', body = null) {
  const seen = swatches(cover);
  const best = (score) => seen.reduce((a, b) => (score(b) > score(a) ? b : a));
  const main = best((s) => s.share * (0.05 + Math.min(s.c, 0.08)));
  const strong = best((s) => s.share ** 0.35 * (0.01 + s.c));
  const pop = hex(clamp(strong.l, 0.5, 0.82), strong.c, strong.h);
  body ||= mode === 'light' ? hex(0.93, Math.min(main.c * 0.3, 0.03), main.h) : seen === PLAIN ? GROUND : hex(0.26, Math.min(main.c * 0.6, 0.065), main.h);
  const ink = inkOn(body, main.h);
  const others = seen.filter((s) => s.c > 0.04 && Math.abs(((s.h - strong.h + 540) % 360) - 180) > 35);
  const second = others.length && others.reduce((a, b) => (b.share ** 0.35 * b.c > a.share ** 0.35 * a.c ? b : a));
  return {
    body, ink, soft: soften(ink, body),
    accent: readable(strong, body, 4.5) || readable(strong, body, 3) || ink,
    second: (second && readable(second, body, 3)) || ink,
    pop, on_pop: inkOn(pop, strong.h),
  };
}

/**
 * A whole colour theme from the cover, as Android makes one: every part is tinted.
 *
 * base, turn    the card, which drifts between the two     ink, soft  words on any of these four
 * near, far     shapes on the card                         line       the progress, and other marks
 */
export function scheme(cover, mode = 'dark', body = null) {
  const seen = swatches(cover), light = mode === 'light';
  const strong = seen.reduce((a, b) => (b.share ** 0.35 * (0.01 + b.c) > a.share ** 0.35 * (0.01 + a.c) ? b : a));
  const apart = ({ h }) => Math.abs(((h - strong.h + 540) % 360) - 180);
  const others = seen.filter((s) => s.c > 0.03 && apart(s) > 30);
  const second = others.length ? others.reduce((a, b) => (b.share ** 0.7 * b.c > a.share ** 0.7 * a.c ? b : a)) : strong;
  const warm = (h) => (h > 70 && h < 118 ? h - 24 : h); // a dark yellow looks like olive, a dark amber still looks like gold
  const tone = ({ c, h }, l, most) => hex(l, Math.min(c, most), l < 0.7 ? warm(h) : h);
  if (body) {
    const ink = inkOn(body, strong.h), soft = soften(ink, body);
    const tint = (colour, share) => { while (share > 0.02 && contrast(soft, mix(body, colour, share)) < 3.4) share -= 0.02; return mix(body, colour, share); };
    const [near, far] = [strong, second].map((s) => hex(light ? 0.75 : 0.6, s.c, s.h));
    return { base: body, turn: body, near: tint(near, 0.36), far: tint(far, 0.24), ink, soft, line: readable(strong, body, 4.5) || ink };
  }
  if (seen === PLAIN && !light) return { base: GROUND, turn: '#211a1a', near: '#3a3030', far: '#2c2424', ink: '#ffffff', soft: '#d8d0d0', line: '#f0e9e9' };
  return light
    ? { base: tone(strong, 0.89, 0.07), turn: tone(second, 0.9, 0.06), near: tone(strong, 0.78, 0.13), far: tone(second, 0.83, 0.095), ink: tone(strong, 0.22, 0.04), soft: tone(strong, 0.38, 0.05), line: tone(strong, 0.45, 0.14) }
    : { base: tone(strong, 0.4, 0.125), turn: tone(second, 0.37, 0.11), near: tone(strong, 0.53, 0.17), far: tone(second, 0.47, 0.13), ink: tone(strong, 0.985, 0.012), soft: tone(strong, 0.92, 0.035), line: tone(strong, 0.86, 0.1) };
}

/**
 * The cover's colours as lights to put on a card: {colour, x, y, size}, each where it is on the
 * cover, from 0 to 1. `veil` is what the words stand on: with a third of it over any light, they are readable.
 */
export function lights(cover, mode = 'dark', body = null) {
  const seen = swatches(cover), light = mode === 'light', { base, soft, near, far } = scheme(cover, mode, body);
  if (body || seen === PLAIN) return { veil: base, lights: [{ colour: near, x: 0.8, y: 0.2, size: 0.5 }, { colour: far, x: 0.2, y: 0.9, size: 0.5 }] };
  const strong = seen.reduce((a, b) => (b.share * (0.02 + b.c) > a.share * (0.02 + a.c) ? b : a));
  const veil = light ? hex(0.95, Math.min(strong.c, 0.03), strong.h) : hex(0.27, Math.min(strong.c * 0.7, 0.075), strong.h);
  const lively = seen.filter(({ c }) => c > 0.035), some = strong.c > 0.07 && lively.length ? lively : seen; // white and grey only turn colours muddy
  const glowing = some.toSorted((a, b) => b.share * (0.04 + b.c) - a.share * (0.04 + a.c)).slice(0, 6).map(({ l, c, h, x, y, share }) => {
    l = light ? clamp(l, 0.72, 0.9) : clamp(l, 0.34, 0.66);
    c = Math.min(c * 1.1, light ? 0.13 : 0.21);
    while ((light ? l < 0.96 : l > 0.2) && contrast(soft, mix(hex(l, c, h), veil, 0.3)) < 4.5) l += light ? 0.01 : -0.01;
    return { colour: hex(l, c, h), x, y, size: Math.sqrt(share) };
  });
  return { veil, lights: glowing.reverse() }; // the strongest on top
}

/**
 * `count` different colours of the cover, around the colour wheel, each readable on `on`. A cover
 * with fewer colours gives lighter and darker ones of those it has.
 */
export function hues(cover, on, count = 4, ratio = 3) {
  const seen = swatches(cover), lively = seen.filter(({ c }) => c > 0.04), bright = luminance(rgb(on)) < 0.18;
  const from = (lively.length ? lively : seen).toSorted((a, b) => b.share ** 0.4 * (0.01 + b.c) - a.share ** 0.4 * (0.01 + a.c)), picked = [];
  const apart = (a, b) => Math.hypot(Math.abs(((a.h - b.h + 540) % 360) - 180) / 24 * Math.min(a.c, b.c) * 10, (a.l - b.l) / 0.16) > 1;
  for (const one of from) if (picked.length < count && picked.every((other) => apart(one, other))) picked.push(one);
  for (let i = 0; picked.length < count; i++) picked.push({ ...picked[i], l: clamp(picked[i].l + (bright ? 0.13 : -0.13), 0.2, 0.93), h: picked[i].h + 14 });
  const wheel = picked[0].h - 40;
  return picked.toSorted((a, b) => ((a.h - wheel + 360) % 360) - ((b.h - wheel + 360) % 360)).map((one) => readable({ ...one, l: clamp(one.l, bright ? 0.6 : 0.3, bright ? 0.86 : 0.62) }, on, ratio) || inkOn(on, one.h));
}

/**
 * One main colour of the cover turning into another, as `steps` colours of the same strength. Mixed as
 * paint they would pass through brown or grey; this goes around the colour wheel. `ink` and `soft` of scheme() are readable on all.
 */
export function slope(cover, mode = 'dark', body = null, steps = 7) {
  const { near, far, base } = scheme(cover, mode, body), seen = swatches(cover), light = mode === 'light';
  if (body || seen === PLAIN) return Array.from({ length: steps }, (_, i) => mix(near, far === near ? base : far, i / (steps - 1)));
  const best = (list, score) => list.reduce((a, b) => (score(b) > score(a) ? b : a)), strong = best(seen, (s) => s.share ** 0.35 * (0.01 + s.c));
  const turn = (a, b) => ((b.h - a.h + 540) % 360) - 180, others = seen.filter((s) => s.c > 0.045 && s.share > 0.04 && Math.abs(turn(strong, s)) > 30 && (light || s.h < 45 || s.h > 118)); // a dark yellow or peach is a brown
  const second = others.length ? best(others, (s) => s.share ** 0.5 * s.c) : { ...strong, h: strong.h + (strong.h > 100 && strong.h < 290 ? 40 : -34) };
  const wide = turn(strong, second), [from, to] = light ? [[0.78, 0.13], [0.83, 0.1]] : [[0.53, 0.17], [0.46, 0.15]], most = Math.min(strong.c, from[1]);
  return Array.from({ length: steps }, (_, i) => {
    const at = i / (steps - 1), c = most + (Math.min(second.c, to[1]) - most) * at, h = (strong.h + wide * at + 360) % 360;
    return hex(from[0] + (to[0] - from[0]) * at, c * (1 - 0.45 * Math.sin(Math.PI * at) * (Math.abs(wide) / 180)), !light && h > 70 && h < 118 ? h - 24 : h);
  });
}

/** The main colours of a cover, with the share of it each one fills and where that is. */
function swatches(cover) {
  if (!cover) return PLAIN;
  const key = createHash('sha1').update(cover).digest('hex');
  if (!kept.has(key)) {
    if (kept.size > 40) kept.clear();
    const picture = pixels(cover);
    kept.set(key, picture ? group(picture) : PLAIN);
  }
  return kept.get(key);
}

/** Median cut: split the pixels into eight boxes of similar colours. */
function group({ width, height, data }) {
  const points = [];
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const at = (Math.floor(((y + 0.5) * height) / 64) * width + Math.floor(((x + 0.5) * width) / 64)) * 4;
    points.push([data[at], data[at + 1], data[at + 2], x, y]);
  }
  const spread = (box) => [0, 1, 2].map((i) => Math.max(...box.map((p) => p[i])) - Math.min(...box.map((p) => p[i])));
  const boxes = [points];
  while (boxes.length < 8) {
    const scores = boxes.map((box) => Math.max(...spread(box)) * Math.sqrt(box.length));
    const at = scores.indexOf(Math.max(...scores));
    if (scores[at] < 1) break;
    const box = boxes[at], widths = spread(box), side = widths.indexOf(Math.max(...widths));
    // Cut at the average rather than the middle pixel, so that a flat colour stays in one box.
    const middle = box.reduce((sum, p) => sum + p[side], 0) / box.length;
    boxes.splice(at, 1, box.filter((p) => p[side] <= middle), box.filter((p) => p[side] > middle));
  }
  return boxes.map((box) => ({
    share: box.length / points.length, x: box.reduce((sum, p) => sum + p[3], 0) / box.length / 63, y: box.reduce((sum, p) => sum + p[4], 0) / box.length / 63,
    ...toLch([0, 1, 2].map((i) => box.reduce((sum, p) => sum + p[i], 0) / box.length)),
  }));
}

function inkOn(background, hue) {
  const better = (a, b) => (contrast(a, background) >= contrast(b, background) ? a : b);
  const tinted = better(hex(0.98, 0.008, hue), hex(0.2, 0.02, hue));
  return contrast(tinted, background) >= 7 ? tinted : better('#ffffff', '#000000');
}

/** Move the ink toward the body for as long as it stays readable. */
function soften(ink, body) {
  for (let step = 9; step > 0; step--) {
    const softer = mix(ink, body, step / 20);
    if (contrast(softer, body) >= 5) return softer;
  }
  return ink;
}

/** The nearest lightness of this colour that reaches the ratio, if any does. */
function readable({ l, c, h }, body, ratio) {
  for (let step = 0; step <= 50; step++) for (const way of [1, -1]) {
    const candidate = hex(clamp(l + way * step * 0.02), c, h);
    if (contrast(candidate, body) >= ratio) return candidate;
  }
  return null;
}

const clamp = (v, low = 0, high = 1) => Math.min(Math.max(v, low), high);
const rgb = (colour) => (colour.length === 4 ? [1, 2, 3].map((i) => parseInt(colour[i] + colour[i], 16)) : [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)));
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (c) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);

function toLch(colour) {
  const [r, g, b] = colour.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(x, y), h: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 };
}

/** OKLCH to hex, giving up colourfulness (never lightness) when a screen cannot show it. */
export function hex(l, c, h) {
  let out;
  for (;;) {
    const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
    const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    out = [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
    if (c < 0.004 || out.every((v) => v >= -0.0005 && v <= 1.0005)) break;
    c *= 0.94;
  }
  return '#' + out.map((v) => {
    v = clamp(v);
    return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
  }).join('');
}
