// What a theme draws with.
//
// A picture in a README cannot fetch anything or run code. So every moving part is drawn where it
// belongs right now, with a CSS animation that carries it to where it will be when the song ends.
// That is how the clocks, needles and tapes keep correct time by themselves.
import { dataLink } from './picture.js';
import { contrast, fromCover } from './palette.js';
import { face, width } from './text.js';

const SYSTEM = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Noto Sans",Helvetica,Arial,sans-serif';
const FONTS = {
  bold: `w-bold,${SYSTEM};font-weight:700`, medium: `w-medium,${SYSTEM};font-weight:500`, black: `w-black,${SYSTEM};font-weight:900`,
  narrow: 'w-narrow,"Arial Narrow",Arial,sans-serif;font-weight:600', thin: `w-thin,${SYSTEM};font-weight:300`,
  serif: 'w-serif,Georgia,serif;font-style:italic', hand: 'w-hand,"Bradley Hand","Segoe Print",cursive',
  mono: 'w-mono,ui-monospace,Menlo,Consolas,monospace;font-weight:700', code: 'w-code,ui-monospace,Menlo,Consolas,monospace',
  crt: 'w-crt,ui-monospace,Menlo,Consolas,monospace', arcade: 'w-arcade,ui-monospace,Menlo,Consolas,monospace',
  comic: 'w-comic,Impact,"Arial Narrow",sans-serif', system: `${SYSTEM};font-weight:500`, strong: `${SYSTEM};font-weight:650`,
  android: `"Google Sans","Google Sans Text",Roboto,${SYSTEM};font-weight:400`, title: `"Google Sans","Google Sans Text",Roboto,${SYSTEM};font-weight:500`,
};
// Apple's and Microsoft's own fonts cannot be embedded, so they are measured with a near match.
const LIKE = { system: ['medium', 1.02], strong: ['bold', 1.02], android: ['medium', 1.01], title: ['medium', 1.04] };

// The icon as Spotify draws it today: developer.spotify.com/documentation/design
const SPOTIFY = 'M48.73 1.31C24.69 .36 4.42 18.93 3.47 42.79C2.51 66.64 21.23 86.75 45.27 87.7C69.32 88.64 89.58 70.07 90.54 46.22C91.49 22.36 72.77 2.25 48.73 1.31ZM67.12 64.64C66.58 65.59 65.52 66.06 64.5 65.92C64.18 65.87 63.87 65.77 63.57 65.61C57.81 62.35 51.54 60.24 44.92 59.31C38.3 58.39 31.68 58.71 25.24 60.26C23.84 60.6 22.44 59.75 22.1 58.36C21.76 56.97 22.62 55.58 24.01 55.24C31.09 53.53 38.37 53.18 45.64 54.2C52.92 55.21 59.81 57.54 66.15 61.12C67.4 61.82 67.83 63.4 67.12 64.64ZM72.85 53.29C71.96 54.92 69.9 55.53 68.26 54.65C61.53 51.03 54.23 48.66 46.58 47.59C38.93 46.52 31.26 46.81 23.78 48.44C23.37 48.53 22.97 48.54 22.58 48.49C21.22 48.3 20.06 47.3 19.75 45.89C19.35 44.08 20.5 42.29 22.32 41.89C30.6 40.08 39.07 39.76 47.52 40.94C55.97 42.12 64.03 44.74 71.48 48.74C73.13 49.62 73.73 51.65 72.85 53.29ZM79.19 40.5C78.36 42.09 76.62 42.92 74.92 42.68C74.46 42.62 74.01 42.48 73.58 42.25C65.73 38.2 57.28 35.53 48.46 34.3C39.64 33.07 30.77 33.33 22.11 35.08C19.86 35.53 17.66 34.09 17.2 31.85C16.75 29.62 18.2 27.44 20.45 26.99C30.05 25.05 39.86 24.77 49.62 26.13C59.38 27.48 68.73 30.45 77.42 34.93C79.46 35.98 80.25 38.48 79.19 40.5Z';
const NOTE = 'M9 3v11.6A4 4 0 1 0 11 18V7.6l8-1.8v6.8A4 4 0 1 0 21 16V.5z';

/** A short decimal for the SVG. */
export const n = (value, digits = 2) => String(Number(value.toFixed(digits)) || 0);
export const esc = (words) => String(words).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const clean = (words) => String(words ?? '').toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ufffd-\uffff]/g, '').replace(/\s+/g, ' ').trim();
export const range = (count, make) => Array.from({ length: count }, (_, i) => make(i)).join('');
const two = (v) => String(v).padStart(2, '0');

/** 214 becomes 3:34 */
export function stamp(seconds) {
  seconds = Math.floor(seconds);
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = seconds % 60;
  return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

export function ago(ms) {
  const minutes = Math.floor(ms / 60_000), days = Math.floor(minutes / 1440);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`;
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** The same numbers every time for the same words, so a song always looks the same. */
export function diceFor(words) {
  let seed = 2166136261;
  for (const letter of words) seed = Math.imul(seed ^ letter.codePointAt(0), 16777619);
  const roll = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { roll, between: (low, high) => low + (high - low) * roll(), pick: (list) => list[Math.floor(roll() * list.length)] };
}

/** How something moves. Written into a tag, it becomes the class and style that do it. */
class Motion {
  constructor(base, runs, kind = 'move') { [this.base, this.runs, this.kind] = [base, runs, kind]; }
  toString() {
    const style = [this.base, this.runs.length && `animation:${this.runs.join(',')}`].filter(Boolean).join(';');
    return `class="${this.kind}" style="${style}"`;
  }
}

export class Sheet {
  #letters = new Map();
  #frames = new Map();
  #css = [];
  #ids = 0;

  constructor(size, { now, cover = null, plays = [], mode = 'dark', body = null, border = null, show = 'recent', at = Date.now() }) {
    const songed = now.state !== 'off';
    [this.w, this.h] = size;
    // Songs from Spotify never stand beside songs from another service: its design rules ask for that.
    const spotify = (songed ? now : plays[0])?.app === 'spotify';
    Object.assign(this, { mode, plays: plays.filter((play) => (play.app === 'spotify') === spotify), show, now, at_: at });
    this.bare = body === 'none'; // no body: only the drawing, for a desktop or a page of any colour
    this.c = fromCover(cover, mode, this.bare ? null : body);
    [this.art, this.chosen, this.edge] = [cover, this.bare ? null : body, border]; // for a theme that makes its own colours
    this.border = border || (this.bare ? 'none' : this.c.body);
    this.playing = now.state === 'playing';
    this.shown = songed;
    this.resting = !this.playing; // needles up, lamps out, and no line: a paused song looks like the last one
    this.title = songed ? clean(now.title) || 'Untitled' : 'Nothing playing';
    this.artist = songed ? clean(now.artist) || 'Unknown artist' : 'Back soon';
    this.album = songed ? clean(now.album) : '';
    this.length = this.playing ? (now.duration || 0) / 1000 : 0; // a song that does not play shows no time
    this.elapsed = this.playing ? Math.min((now.progress || 0) / 1000, this.length || Infinity) : 0;
    this.part = this.length ? this.elapsed / this.length : 0;
    this.left = this.length ? Math.max(this.length - this.elapsed, 0.1) : 600;
    this.total = this.length ? stamp(this.length) : '';
    this.dice = diceFor(this.title + this.artist);
    // The app hears the real tempo and energy. Without it, every song gets a steady tempo of its own.
    const between = (value, low, high) => (typeof value === 'number' && value >= low && value <= high ? value : null);
    this.tempo = between(now.tempo, 40, 220) ?? Math.round(this.dice.between(86, 124));
    this.energy = between(now.energy, 0, 1) ?? 0.6;
    this.beat = 60 / this.tempo;
    const when = now.playedAt ? ago(Math.max(at - now.playedAt, 0)) : '', on = now.app === 'spotify' ? ' on Spotify' : '';
    this.status = { playing: '', paused: 'Paused', last: `Played ${when}`.trim(), off: '' }[now.state];
    this.brief = { playing: '', paused: 'Paused', last: when || 'Played', off: '' }[now.state];
    this.tip = songed ? `${this.title} by ${this.artist}${now.app === 'spotify' ? '. Listen on Spotify' : ''}` : '';
    this.label = songed
      ? `${{ playing: 'Playing', paused: 'Paused', last: 'Last played' }[now.state]}${on}${now.state === 'last' && when ? `, ${when}` : ''}: ${this.title} by ${this.artist}`
      : 'Nothing playing right now';
  }

  /** Colours that are readable on another background, such as a screen or a sheet of paper. */
  on(background, mode = 'dark') { return fromCover(this.art, mode, background); }

  css(rules) { this.#css.push(rules); return ''; }
  id(kind = 'i') { return `${kind}${++this.#ids}`; }

  // ---- Words

  wide(words, font, size) {
    const [like, factor] = LIKE[font] || [font, 1];
    return width(words, like, size) * factor;
  }

  /** Note which letters a font will need. */
  use(font, words) {
    if (!this.#letters.has(font)) this.#letters.set(font, new Set());
    for (const letter of words) this.#letters.get(font).add(letter);
    return font;
  }

  /** One line of words. Words too long for the room scroll through it. */
  text(words, font, size, x, y, { room = Infinity, fill = this.c.ink, anchor = 'start', extra = '' } = {}) {
    if (!words) return '';
    this.use(font, words);
    const long = this.wide(words, font, size), look = `class="${font}" font-size="${n(size)}" fill="${fill}" ${extra}`;
    if (long <= room) return `<text ${look} x="${n(x)}" y="${n(y)}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}>${esc(words)}</text>`;
    const from = anchor === 'middle' ? x - room / 2 : anchor === 'end' ? x - room : x, shift = long + size * 2, edge = this.id('edge'), fade = this.id('fade');
    const run = this.frames(`0%,14%{transform:none}100%{transform:translateX(${n(-shift)}px)}`);
    const box = `x="${n(from)}" y="${n(y - size * 1.2)}" width="${n(room)}" height="${n(size * 1.8)}"`;
    const once = (at) => `<text ${look} x="${n(at)}" y="${n(y)}">${esc(words)}</text>`;
    return `<linearGradient id="${edge}"><stop offset=".9" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>`
      + `<mask id="${fade}" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="url(#${edge})"/></mask>`
      + `<g mask="url(#${fade})"><g style="animation:${run} ${n(shift / 30 + 2)}s linear infinite">${once(from)}${once(from + shift)}</g></g>`;
  }

  /** The words cut into at most `most` lines that fit the room; the last one ends in … if need be. */
  wrap(words, font, size, room, most = 3) {
    const fits = (line) => this.wide(line, font, size) <= room, lines = [];
    let line = '';
    const cut = (word) => { // a word longer than a line
      let head = '';
      for (const letter of word) { if (!fits(head + letter)) break; head += letter; }
      return head || [...word][0];
    };
    for (let word of words.split(' ')) {
      if (line && fits(`${line} ${word}`)) { line += ` ${word}`; continue; }
      if (line) lines.push(line);
      while (!fits(word) && lines.length <= most) { const head = cut(word); lines.push(head); word = word.slice(head.length); }
      line = word;
      if (lines.length > most) break;
    }
    if (line) lines.push(line);
    if (lines.length <= most) return lines;
    let last = lines[most - 1];
    while (last && !fits(`${last}…`)) last = [...last].slice(0, -1).join('');
    return [...lines.slice(0, most - 1), `${last.trimEnd()}…`];
  }

  /** The largest of these sizes at which the words fit whole: {size, lines}. */
  fit(words, font, room, sizes, most = 3) {
    for (const size of sizes) {
      const lines = this.wrap(words, font, size, room, most);
      if (lines.join('').replaceAll(' ', '') === words.replaceAll(' ', '') && !words.split(' ').some((word) => this.wide(word, font, size) > room)) return { size, lines };
    }
    return { size: sizes.at(-1), lines: this.wrap(words, font, sizes.at(-1), room, most) };
  }

  // ---- Time

  /** The digits of the elapsed time. Each has `draw(x, y, font, size, fill)`, a reel that turns by itself. */
  digits() {
    const reels = { s: [10, 10], S: [60, 6], m: [600, 10], M: [3600, 6], h: [36_000, 10] };
    const shape = this.length < 600 ? 'm:Ss' : this.length < 3600 ? 'Mm:Ss' : 'h:Mm:Ss';
    return [...shape].map((place) => {
      if (place === ':') return { colon: true };
      const [turn, faces] = reels[place], now = Math.floor(((this.elapsed % turn) * faces) / turn);
      // A hair past the end, so that every reel reaches its last digit.
      const turns = this.length ? ((this.length + 0.1) / turn).toFixed(6) : 9999;
      // A window with the digits below each other behind it. `strip(faces)` draws them, one every `step`.
      const reel = (x, y, wide, step, strip) => `<svg x="${n(x)}" y="${n(y)}" width="${n(wide)}" height="${n(step)}"><g class="move" transform="translate(0 ${n(-now * step)})" style="animation:${this.frames(`0%{transform:none}100%{transform:translateY(${n(-step * faces)}px)}`)} ${turn}s steps(${faces}) ${n(-this.elapsed)}s ${turns} forwards">${strip(faces)}</g></svg>`;
      return { now, reel, draw: (x, y, font, size, fill) => {
        this.use(font, '0123456789');
        const step = Math.round(size * 1.5), high = size * 1.1, half = size * 0.6;
        return reel(x - half, y - high, half * 2, step, () => `<text class="${font}" font-size="${n(size)}" fill="${fill}" text-anchor="middle" y="${n(high)}">${range(faces + 1, (i) => `<tspan x="${n(half)}" dy="${i ? step : 0}">${i % faces}</tspan>`)}</text>`);
      } };
    });
  }

  /** Without a length nobody knows how far the song is, so a word stands in for the clock. */
  #word(font, size) {
    const long = this.wide('Playing', font, size);
    return [size > 24 ? Math.min(size, (size * this.wide('0:00', font, size)) / long) : size, 'Playing'];
  }

  clockWidth(font, size) {
    if (!this.length) { const [fit, word] = this.#word(font, size); return this.wide(word, font, fit); }
    const digit = this.wide('0', font, size), colon = this.wide(':', font, size);
    return this.digits().reduce((sum, d) => sum + (d.colon ? colon : digit), 0);
  }

  /** The elapsed time, ticking. */
  clock(font, size, x, y, { fill = this.c.soft, anchor = 'start' } = {}) {
    if (!this.length) { const [fit, word] = this.#word(font, size); return this.text(word, font, fit, x, y, { fill, anchor }); }
    const digit = this.wide('0', font, size), colon = this.wide(':', font, size), whole = this.clockWidth(font, size);
    if (anchor !== 'start') x -= anchor === 'end' ? whole : whole / 2;
    return this.digits().map((d) => {
      const step = d.colon ? colon : digit, middle = x + step / 2;
      x += step;
      return d.colon ? this.text(':', font, size, middle, y, { fill, anchor: 'middle' }) : d.draw(middle, y, font, size, fill);
    }).join('');
  }

  /** The clock and the length while playing, otherwise words such as "Paused at 1:02". */
  time(font, size, x, y, { fill = this.c.soft, anchor = 'start', room = Infinity } = {}) {
    if (!this.playing) return this.text(this.status, font, size, x, y, { fill, anchor, room });
    const whole = this.clockWidth(font, size), total = this.total && `of ${this.total}`, gap = total ? size * 0.4 : 0;
    const all = whole + gap + this.wide(total, font, size);
    if (anchor !== 'start') x -= anchor === 'end' ? all : all / 2;
    return this.clock(font, size, x, y, { fill }) + this.text(total, font, size, x + whole + gap, y, { fill });
  }

  // ---- Motion

  /** Name for a set of keyframes; the same frames are only written once. */
  frames(body) {
    if (!this.#frames.has(body)) this.#frames.set(body, `k${this.#frames.size + 1}`);
    return this.#frames.get(body);
  }

  /**
   * Follows the song: `place(share)` is the CSS when that share of the song has been played.
   * A curve needs several `steps`. A path with corners takes the shares where it turns instead.
   */
  along(place, steps = 1) {
    const stops = Array.isArray(steps)
      ? [0, ...steps.filter((share) => share > this.part && share < 1).map((share) => (share - this.part) / (1 - this.part)), 1]
      : Array.from({ length: steps + 1 }, (_, i) => i / steps);
    const body = stops.map((stop) => `${n(stop * 100, 3)}%{${place(this.part + (1 - this.part) * stop)}}`).join('');
    return new Motion(place(this.part), [`${this.frames(body)} ${n(this.left)}s linear forwards`]);
  }

  /** Changes once, when the song reaches this share of its length. */
  when(share, before, after, fade = 0.5) {
    const wait = this.length ? share * this.length - this.elapsed : Infinity;
    if (wait <= 0 && !this.resting) return new Motion(after, []);
    if (wait > 90_000 || this.resting) return new Motion(before, []);
    return new Motion(before, [`${this.frames(`0%{${before}}100%{${after}}`)} ${n(fade)}s ${n(wait)}s forwards`]);
  }

  /** Repeats until the song ends. `keyframes` is the inside of a CSS @keyframes rule. */
  loop(keyframes, seconds, { delay = 0, ease = 'ease-in-out', back = false, base = '' } = {}) {
    return new Motion(base, [`${this.frames(keyframes)} ${n(seconds)}s ${ease} ${n(delay)}s ${Math.ceil((this.left + Math.abs(delay)) / seconds)}${back ? ' alternate' : ''} forwards`]);
  }

  /**
   * Moves with the music. `look(level)` is the CSS for silence (0) up to full volume (1), and
   * `band` is what to follow: 0 (deep bass) to 15 (high treble), 'bass', 'mid', 'treble' or 'level'.
   *
   * In a README nothing can hear the song, so the pulse keeps its tempo instead. On a page that
   * can (public/widget), the same frames are scrubbed by the real sound: see `.live` below.
   */
  pulse(look, { band = 'bass', rest = 0.3, beats = 1 } = {}) {
    const deep = typeof band === 'number' ? band / 15 : { bass: 0, level: 0.3, mid: 0.5, treble: 1 }[band];
    const hook = `--v:var(--${typeof band === 'number' ? `b${n(band, 0)}` : band},0);--k:${this.frames(`0%{${look(0)}}100%{${look(1)}}`)}`;
    if (!this.playing) return new Motion(`${look(rest)};${hook}`, [], 'move pulse');
    // Bass lands on the beat; the higher the band, the more it plays in between.
    const { roll } = this.dice, loud = 0.4 + 0.6 * this.energy, stops = [];
    for (let half = 0; half < 8; half++) {
      const strong = half % 2 === 0, hit = strong ? 1 - deep * 0.6 * roll() - (half % 4 ? 0.18 : 0) : 0.12 + (0.2 + deep * 0.6) * roll();
      stops.push(hit * loud);
    }
    const frames = [...stops, stops[0]].map((level, i) => `${n(i * 12.5)}%{${look(Math.round(level * 100) / 100)}}`).join('');
    const seconds = 4 * beats * this.beat;
    return new Motion(`${look(rest)};${hook}`, [`${this.frames(frames)} ${n(seconds, 3)}s ease-in-out ${Math.ceil(this.left / seconds)} forwards`], 'move pulse');
  }

  /** Turns, ending where it is when the song does. */
  spin(seconds) {
    return new Motion('', [`${this.frames('100%{transform:rotate(360deg)}')} ${n(seconds)}s linear ${n(this.left / seconds)} forwards`]);
  }

  /** A line that draws itself as the song plays. */
  trace(d, attributes) {
    return `<path d="${d}" fill="none" pathLength="1" stroke-dasharray="1 2" ${attributes} ${this.along((share) => `stroke-dashoffset:${n(1 - share, 4)}`)}/>`;
  }

  /** Uncovers what is drawn in a box from left to right, between two shares of the song. */
  reveal(x, y, w, h, art, from = 0, to = 1) {
    // A window slides in while its contents slide back by as much. Moving parts are all that
    // every browser animates inside a picture; a growing clip-path is not.
    const box = this.id('box'), gap = (share) => w * (1 - Math.min(Math.max((share - from) / (to - from), 0), 1));
    const slide = (way) => this.along((share) => `transform:translateX(${n(way * gap(share))}px)`, [from, to]);
    return `<clipPath id="${box}"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"/></clipPath><g clip-path="url(#${box})"><g ${slide(-1)}><g clip-path="url(#${box})"><g ${slide(1)}>${art}</g></g></g></g>`;
  }

  // ---- Parts

  /** The widget's own shape. */
  body({ round = 14, fill = this.c.body } = {}) {
    return `<rect x=".5" y=".5" width="${this.w - 1}" height="${this.h - 1}" rx="${round}" fill="${this.bare ? 'none' : fill}" stroke="${this.border}"/>`;
  }

  /** The cover is never cropped, tinted, moved or drawn on, and its corners are 4 or 8 pixels: Spotify's design rules. */
  cover(x, y, size, round = 4) {
    round = round > 4 ? 8 : 4;
    const link = dataLink(this.art), clip = this.id('cover'), cx = n(x + size / 2), cy = n(y + size / 2);
    const box = `x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}"`;
    if (link) return `<clipPath id="${clip}"><rect ${box} rx="${round}"/></clipPath><image href="${link}" ${box} clip-path="url(#${clip})"/>`;
    return `<rect ${box} rx="${round}" fill="${this.c.pop}"/><g fill="none" stroke="${this.c.on_pop}" stroke-opacity=".5">${[0.36, 0.28, 0.2].map((r) => `<circle cx="${cx}" cy="${cy}" r="${n(size * r)}"/>`).join('')}</g><circle cx="${cx}" cy="${cy}" r="${n(size * 0.07)}" fill="${this.c.on_pop}"/>`;
  }

  /**
   * The Spotify logo when the music comes from there, otherwise a plain note. Spotify's design rules:
   * black or white, never under 21 pixels, and room around it of half its height.
   */
  logo(x, y, size = 24, fill = this.c.ink) {
    const spotify = (this.shown ? this.now : this.plays[0])?.app === 'spotify', box = `x="${n(x)}" y="${n(y)}" width="${n(size)}" height="${n(size)}"`;
    if (!spotify) return `<svg ${box} viewBox="-2 -2 28 28"><path fill="${fill}" d="${NOTE}"/></svg>`;
    return `<svg id="spotify" ${box} viewBox="3.4 .9 87.2 87.2"><path fill="${contrast(fill, '#000000') > contrast(fill, '#ffffff') ? '#ffffff' : '#000000'}" d="${SPOTIFY}"/></svg>`;
  }

  /** Equaliser bars that are also the progress bar: each lights up when the song reaches it. */
  bars(x, bottom, { count, step, width: wide, low, high, on = this.c.accent, off = this.c.ink, dim = 0.28 }) {
    const look = (level) => `transform:scaleY(${n(0.16 + 0.84 * level)})`, kinds = Math.min(count, 32);
    const moves = Array.from({ length: kinds }, (_, i) => this.pulse(look, { band: Math.floor((i / kinds) * 16), rest: this.shown ? 0.55 : 0 }));
    return `<g class="bars">${range(count, (i) => {
      const tall = this.dice.between(low, high), move = this.when((i + 0.5) / count, `fill:${off};fill-opacity:${dim}`, `fill:${on};fill-opacity:1`);
      return `<g ${move}><rect x="${n(x + i * step)}" y="${n(bottom - tall)}" width="${wide}" height="${n(tall)}" rx="${wide / 2}" ${moves[Math.floor((i / count) * moves.length)]}/></g>`;
    })}</g>`;
  }

  /** The whole picture around what a theme drew. */
  page(art) {
    const fonts = [...this.#letters].sort().map(([font, letters]) => (LIKE[font] ? '' : face(font, [...letters].join(''))) + `.${font}{font-family:${FONTS[font]}}`).join('');
    const frames = [...this.#frames].map(([body, name]) => `@keyframes ${name}{${body}}`).join('\n');
    const url = /^https:\/\//.test(this.now.url || '') && this.now.url, tip = this.tip && `<title>${esc(this.tip)}</title>`; // the whole name, however little fits
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${this.w}" height="${this.h}" viewBox="0 0 ${this.w} ${this.h}" role="img" aria-label="${esc(this.label)}">
<style>
${fonts}text{white-space:pre}.bars rect{transform-box:fill-box;transform-origin:bottom}
${frames}
.live .pulse{animation:var(--k) 1s linear calc(var(--v)*-1s) both paused!important}
${this.#css.join('\n')}${this.playing ? '' : '\n.move{animation-play-state:paused!important}'}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
${url ? `<a href="${esc(url)}" target="_blank">${tip}${art}</a>` : tip + art}
</svg>
`;
  }
}
