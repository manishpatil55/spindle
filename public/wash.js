// From one song to the next, as Android's player does it: the new card spreads out in a circle from
// where the button is, which here is the cover, and its words slide into place. The covers change at
// once and whole, because Spotify's design rules want no effects on them.
// Works for pictures (<img>) and for drawings in the page (<svg>).
const SOFT = 28, TIME = 1300, SLIDE = 600; // pixels, and milliseconds
const EASE = 'cubic-bezier(.35, .1, .25, 1)';
let ready = false; // older browsers cannot move a mask, and change at once
try {
  CSS.registerProperty({ name: '--spindle-wash', syntax: '<length>', inherits: false, initialValue: '0px' });
  ready = true;
} catch {}

/** Where the circle starts: the middle of the cover in shares of the picture, and how far its corners are. */
export function source([wide, high], cover) {
  const [x, y, size] = cover ?? [wide * 0.8, high * 0.5, 0];
  return { x: (x + size / 2) / wide, y: (y + size / 2) / high, reach: (size * Math.SQRT1_2) / wide };
}

/** What a drawing in the page says about itself, as `source` wants it. */
function read(svg) {
  const [, , w, h] = (svg.getAttribute('viewBox') || '').split(' ').map(Number), cover = svg.querySelector('image');
  return [[w || 1, h || 1], cover && ['x', 'y', 'width'].map((name) => Number(cover.getAttribute(name)))];
}

/**
 * Puts `next` in the box in place of what is there. With `flows`, one becomes the other.
 * `size` and `cover` say where the cover is in a picture; a drawing says so itself.
 */
export async function swap(box, next, flows, size, cover) {
  // Nothing is moved about in the page, because that would start its animations again.
  const old = box.lastElementChild;
  for (const one of [...box.children]) if (one !== old) one.remove();
  box.append(next);
  if (ready && old && flows && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await wash(old, next, source(...(next.localName === 'svg' ? read(next) : [size ?? [next.width || 1, next.height || 1], cover])));
  }
  old?.remove();
}

async function wash(old, next, { x, y, reach }) {
  const { width, height } = next.getBoundingClientRect(), from = reach * width + SOFT * 2, far = Math.hypot(width, height) + SOFT * 2;
  // The old one leaves only where the new one is already whole, so no gap shows between them.
  const edge = (by, inside, outside) => `radial-gradient(circle at ${x * 100}% ${y * 100}%, ${inside} calc(var(--spindle-wash) - ${by}px), ${outside} calc(var(--spindle-wash) - ${by - SOFT}px))`;
  next.style.maskImage = edge(SOFT, '#000', 'transparent');
  old.style.maskImage = edge(SOFT * 2, 'transparent', '#000');
  const moves = [old, next].map((one) => one.animate([{ '--spindle-wash': `${from}px` }, { '--spindle-wash': `${far}px` }], { duration: TIME, easing: EASE, fill: 'both' }));
  for (const words of next.querySelectorAll?.('.enter') ?? []) {
    moves.push(words.animate([{ transform: 'translateX(32px)', opacity: 0 }, { opacity: 1, offset: 0.28 }, { transform: 'none', opacity: 1 }], { duration: SLIDE, easing: 'cubic-bezier(.05, .7, .1, 1)' }));
  }
  await Promise.allSettled(moves.map((one) => one.finished));
  next.style.maskImage = '';
  for (const one of moves) one.cancel();
}

/** Gives the parts of a drawing names of their own, so that two drawings can share a page. */
export function rename(svg, tag) {
  const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
  const names = new Set([...svg.matchAll(/@keyframes ([\w-]+)|\.([\w-]+)\{font-family|font-family:(w-[\w-]+)/g)].map(([, ...found]) => found.find(Boolean)));
  const word = new RegExp(`(^|[^\\w-])(${[...names].join('|')})(?![\\w-])`, 'g'), again = (css) => (names.size ? css.replace(word, `$1$2-${tag}`) : css);
  return svg
    .replace(/<style>[^<]*<\/style>/g, (css) => css.split(/(url\([^)]*\))/).map((part, i) => (i % 2 ? part : again(part))).join('')) // not inside the fonts
    .replace(/ (?:class|style)="[^"]*"/g, again)
    .replace(/( id="|url\(#|href="#)([^")]+)/g, (all, lead, id) => (ids.has(id) ? `${lead}${id}-${tag}` : all));
}
