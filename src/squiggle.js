// The progress line of Android's media player.
//
// The numbers are Android's own (SquigglyProgress and dimens.xml in its SystemUI): a wave 20 long and
// 1.5 high, drawn 2 thick, that slips to the left by 8 a second whatever the song is. It dies away
// over one and a half wavelengths. Late in the song that is around the play position; early on the
// wave runs ahead of it, faintly, so that a song that has just begun has a wave as well.
import { n, range } from './sheet.js';

const LONG = 20, TALL = 1.5, THICK = 2, SPEED = 8, FADE = LONG * 1.5, FAINT = 77 / 255;
const EARLY = 0.2, MEET = 0.6; // where the wave ends at the start, and from where on it ends at the play position
const SLICES = 12, SLICE = FADE / SLICES;

const end = (share) => (share > MEET ? share : EARLY + (MEET - EARLY) * (share / MEET));
/** A wave that starts on a crest. */
const wave = (from, tall, waves, y = 0) => `M${n(from)} ${n(y - tall)}c${LONG / 4} 0 ${LONG / 4} ${n(tall * 2, 3)} ${LONG / 2} ${n(tall * 2, 3)}` + range(waves * 2 - 1, (i) => `s${LONG / 4} ${n(tall * (i % 2 ? 2 : -2), 3)} ${LONG / 2} ${n(tall * (i % 2 ? 2 : -2), 3)}`);

/** `x` and `y` are where the line starts and its middle. Without a length, the wave fills it. */
export function squiggle(s, { x, y, wide, colour }) {
  const flat = (from, opacity = 1) => `<rect x="${n(from)}" y="${-THICK / 2}" width="${n(wide)}" height="${THICK}" fill="${colour}" fill-opacity="${opacity}"/>`;
  const at = (share) => `transform:translateX(${n(wide * share)}px)`;
  const place = (art) => `<g transform="translate(${n(x)} ${n(y)})">${art}</g>`;
  if (s.resting) return place(flat(0, n(FAINT)));

  const thumb = `<g ${s.along(at)}><rect x="-2" y="-8" width="4" height="16" rx="2" fill="${colour}"/></g>`;
  // The part that was played, and the part to come: the same line, bright and faint.
  const both = (line) => `<clipPath id="rest"><rect y="-6" width="${n(wide)}" height="12"/></clipPath><g opacity="${n(FAINT)}" clip-path="url(#rest)"><g ${s.along(at)}><clipPath id="ahead"><rect y="-6" width="${n(wide)}" height="12"/></clipPath><g clip-path="url(#ahead)"><g ${s.along((share) => at(-share))}>${line}</g></g></g></g>`
    + s.reveal(-1, -6, wide + 1, 12, line);
  if (!s.playing) return place(both(flat(0)) + thumb);

  // It goes by the clock on the wall, so a fresh drawing carries on where the last one was.
  const phase = (SPEED * (s.at_ / 1000)) % LONG;
  /** Slips left by one wavelength at a time, so its seam never shows. */
  const slip = (from, speed, start = 0, until = s.left) => ({
    base: `transform:translateX(${n(-from, 3)}px)`,
    run: `${s.frames(`0%{transform:translateX(${n(-from, 3)}px)}100%{transform:translateX(${n(-from - LONG, 3)}px)}`)} ${(LONG / speed).toFixed(5)}s linear ${n(start, 3)}s ${n(((until - start) * speed) / LONG, 3)} forwards`,
  });
  const look = (steps) => `class="move" style="${steps[0].base};animation:${steps.map(({ run }) => run).join(',')}"`;
  const line = (d) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${THICK}"`;
  const crests = Array.from({ length: 17 }, (_, i) => `${n(i * 6.25)}%{transform:translateY(${n(-TALL * Math.cos(((phase / LONG) + i / 16) * 2 * Math.PI), 3)}px)}`);
  const cap = `<circle r="${THICK / 2}" fill="${colour}" class="move" style="animation:${s.frames(crests.join(''))} ${LONG / SPEED}s linear ${n((s.left * SPEED) / LONG, 3)} forwards"/>`;
  const long = `${line(wave(0, TALL, Math.ceil(wide / LONG) + 2))} ${look([slip(phase, SPEED)])}/>`;
  if (!s.length) return place(`<clipPath id="line"><rect y="-6" width="${n(wide)}" height="12"/></clipPath><g clip-path="url(#line)">${long}</g>${cap}`);

  // Where it dies away, the wave is drawn in thin slices, each a little lower than the one before.
  // They travel with the song, so inside them the wave slips by a little faster.
  const pace = (share) => (wide / s.length) * (share >= MEET ? 1 : (MEET - EARLY) / MEET), meet = s.length * MEET - s.elapsed;
  const from = (((phase + wide * end(s.part) - FADE / 2) % LONG) + LONG) % LONG, first = SPEED + pace(s.part);
  const steps = [slip(from, first)];
  if (meet > 0) steps.push(slip((from + first * meet) % LONG, SPEED + pace(1), meet));
  const slipping = look(steps);
  const slices = range(SLICES, (i) => `<svg x="${n(i * SLICE)}" y="-6" width="${SLICE + 0.5}" height="12">${line(wave(-i * SLICE, TALL * (1 - (i + 0.5) / SLICES), 5, 6))} ${slipping}/></svg>`);
  const edge = (by) => (share) => `transform:translateX(${n(wide * (end(share) - 1) + by)}px)`, back = (by) => (share) => `transform:translateX(${n(wide * (1 - end(share)) - by)}px)`;
  const whole = `<clipPath id="wave"><rect x="-1" y="-6" width="${n(wide + 1)}" height="12"/></clipPath><g ${s.along(edge(-FADE / 2 + 0.3), [MEET])}><g clip-path="url(#wave)"><g ${s.along(back(-FADE / 2 + 0.3), [MEET])}>${long}</g></g></g>`
    + `<g ${s.along((share) => `transform:translateX(${n(wide * end(share) - FADE / 2)}px)`, [MEET])}>${slices}${flat(FADE)}</g>${cap}`;
  return place(both(whole) + thumb);
}
