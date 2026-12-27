// Tells the Turntable page what is playing, and keeps time between answers. On your own computer the app
// says so the moment it changes; on the website the page asks every few seconds.
//
//   import { listen, fill } from '/live.js';
//   listen((now) => fill(now));
//
// Add ?demo=night-bus to the page to try it with an invented song, and ?bg=none for a see-through
// background.

import { follow } from '/listen.js';

const params = new URLSearchParams(location.search);
const demo = params.get('demo');
const SOURCE = '/api/now-playing' + (demo ? `?demo=${encodeURIComponent(demo)}` : '');
const NEXT = { playing: 5000, paused: 5000, last: 10000, off: 15000, lost: 30000 };

if (params.get('bg') === 'none') document.documentElement.classList.add('see-through');

/** Calls onChange(now) with every answer. now.at() is the position in ms at this instant. */
export function listen(onChange) {
  let timer = 0;
  let shown = null;

  function take(now) {
    const heard = performance.now(), length = now.duration_ms || 0;
    now.at = () => {
      const passed = now.state === 'playing' ? performance.now() - heard : 0;
      return Math.min((now.progress_ms || 0) + passed, length || Infinity);
    };
    now.share = () => (length ? now.at() / length : 0);
    now.isNew = !shown || shown.title !== now.title || shown.artist !== now.artist;
    shown = now;
    for (const [name, colour] of Object.entries(now.colors || {})) {
      document.documentElement.style.setProperty(`--${name.replace('_', '-')}`, colour);
    }
    for (const logo of document.querySelectorAll('.logo')) {
      logo.style.visibility = now.app === 'spotify' ? '' : 'hidden'; // only on its own songs
      const [r, g, b] = getComputedStyle(logo).color.match(/[\d.]+/g).map(Number);
      logo.style.fill = r + g + b > 382 ? '#fff' : '#000'; // Spotify allows nothing in between
    }
    onChange(now);
    // Colours fade from song to song, but the first song's colours are simply there.
    requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('tuned')));
  }

  async function ask() {
    clearTimeout(timer);
    if (document.hidden) return; // asks again when the page is looked at
    let now;
    try {
      const answer = await fetch(SOURCE);
      now = await answer.json();
      if (!answer.ok) now = { state: 'lost', problem: now.error, fix: now.fix };
    } catch {
      now = { state: 'lost', problem: 'offline', fix: 'Check the connection.' };
    }
    take(now);
    const left = now.state === 'playing' && now.duration_ms ? now.duration_ms - now.at() + 800 : Infinity;
    timer = setTimeout(ask, Math.min(NEXT[now.state] ?? 15000, Math.max(left, 1000)));
  }

  function keepAsking() {
    document.addEventListener('visibilitychange', () => document.hidden || ask());
    ask();
  }

  if (demo || !['127.0.0.1', 'localhost'].includes(location.hostname)) return keepAsking();
  follow((kind, value) => {
    if (kind === 'now') take(value);
    if (kind === 'none') keepAsking(); // not the app
  });
}

export const stamp = (ms) => {
  const s = Math.floor(ms / 1000);
  const two = (n) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};

/** What to say when there may be no song. */
export const words = (now) => ({
  title: now.title || 'Nothing playing',
  artist: now.artist || (now.state === 'lost' ? 'The music is not connected' : 'Back soon'),
  status: { playing: '', paused: 'Paused', last: 'Last played', off: '', lost: '' }[now.state] ?? '',
});

/** Fills any element marked data-title, data-artist, data-cover or data-link. */
export function fill(now) {
  const text = words(now);
  for (const key of ['title', 'artist']) {
    document.querySelectorAll(`[data-${key}]`).forEach((el) => (el.textContent = text[key]));
  }
  document.querySelectorAll('[data-cover]').forEach((img) => {
    img.hidden = !now.art;
    if (now.art && img.src !== now.art) img.src = now.art;
    img.alt = now.album ? `Cover of ${now.album}` : '';
  });
  document.querySelectorAll('[data-link]').forEach((a) => (now.url ? (a.href = now.url) : a.removeAttribute('href')));
  document.documentElement.dataset.state = now.state;
}

/** Calls draw() on every frame. */
export function everyFrame(draw) {
  const step = () => {
    draw();
    requestAnimationFrame(step);
  };
  step();
}
