// A widget for any website, always showing the current song:
//
//   <script src="https://spindle-widgets.vercel.app/embed.js" type="module"></script>
//   <now-playing theme="dynamic" from="your-share-id"></now-playing>
//
//   theme       one from the gallery             width       in pixels; the theme's own size if left out
//   mode        dark, light, or auto to follow   background  a hex colour, or none
//               the visitor's setting            border      a hex colour
//   from        whose music: an id from the app  demo        an invented song, such as night-bus
//
// A site with a content security policy needs this site in script-src, img-src and connect-src.

import { swap } from './wash.js';

const HOME = new URL(import.meta.url).origin;
const EVERY = 15_000;
const CARD = { size: [380, 184], cover: [292, 52, 72] }; // what an unknown theme becomes
const LOOK = { theme: 'theme', background: 'background_color', border: 'border_color', from: 'from', demo: 'demo' };

/** The address query for a set of attributes. `get` gives an attribute's value, or null. */
export function query(get, dark) {
  const ask = new URLSearchParams();
  for (const [attribute, name] of Object.entries(LOOK)) if (get(attribute) != null) ask.set(name, get(attribute));
  const mode = get('mode');
  if (mode === 'light' || (mode === 'auto' && !dark)) ask.set('mode', 'light');
  return ask;
}

/** The song in words, for people who cannot see the picture. */
export function describe(now) {
  const lead = { __proto__: null, playing: 'Now playing', paused: 'Paused', last: 'Last played' }[now?.state];
  return lead && now.title ? `${lead}: ${now.title}${now.artist ? ` by ${now.artist}` : ''}` : 'Nothing playing';
}

/** Whether the picture has to be drawn again. `at` is when each answer arrived. */
export function changed(before, now) {
  if (!before || ['state', 'title', 'artist', 'art'].some((key) => (before[key] ?? null) !== (now[key] ?? null))) return true;
  if (now.state !== 'playing') return false;
  // An answer may be 5 seconds old, so only a clear jump counts as a seek.
  return Math.abs(now.at - now.progress_ms - (before.at - before.progress_ms)) > 8000;
}

/** How long to wait before asking again. */
export function wait(now) {
  if (now?.state !== 'playing' || !now.duration_ms) return EVERY;
  const left = now.duration_ms - now.progress_ms;
  return left > 0 ? Math.min(EVERY, Math.max(left + 1500, 2000)) : 5000; // over, and the next one is about to start
}

/** Only ever a web page, whatever the answer says. */
export const link = (url) => (/^https:\/\//i.test(url ?? '') ? url : null);

/** Width and height on the page. */
export function room([wide, high], width) {
  const chosen = /^\d{1,4}$/.test(width ?? '') && Number(width) ? Number(width) : wide;
  return [chosen, Math.round((chosen * high) / wide)];
}

const load = async (path) => {
  const answer = await fetch(HOME + path, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
  return answer.json();
};

let shapes; // asked once for the whole page
const shapeOf = async (theme) => {
  shapes ??= load('/api/themes').then((list) => new Map(list.map(({ id, size, cover }) => [id, { size, cover }]))).catch(() => new Map());
  return (await shapes).get(theme) ?? CARD;
};

class NowPlaying extends (globalThis.HTMLElement ?? Object) {
  static observedAttributes = [...Object.keys(LOOK), 'mode', 'width'];
  #link; #picture; #shape = CARD; #now = null; #timer = 0; #asked = 0; #drawn = 0; #round = 0; #pictures = 0; #seen = false; #queued = false;
  #watcher; #dark;

  constructor() {
    super();
    // Built by hand, not from HTML text, so that strict security policies have nothing to refuse.
    const style = new CSSStyleSheet(), root = this.attachShadow({ mode: 'open' });
    style.replaceSync(':host{display:inline-block;max-width:100%;vertical-align:top}:host([hidden]){display:none}a{display:grid;grid-template-columns:minmax(0,1fr)}img{grid-area:1/1;display:block;max-width:100%;height:auto}a:focus-visible{outline:2px solid;outline-offset:3px}');
    root.adoptedStyleSheets = [style];
    this.#link = Object.assign(document.createElement('a'), { target: '_blank', rel: 'noopener noreferrer' });
    root.append(this.#link);
    this.#dark = matchMedia('(prefers-color-scheme: dark)');
    this.#watcher = new IntersectionObserver((entries) => {
      this.#seen = entries.at(-1).isIntersecting;
      this.#look();
    });
  }

  connectedCallback() {
    this.#watcher.observe(this);
    document.addEventListener('visibilitychange', this.#look);
    this.#dark.addEventListener('change', this.#recolour);
    this.#restart();
  }

  disconnectedCallback() {
    this.#watcher.disconnect();
    document.removeEventListener('visibilitychange', this.#look);
    this.#dark.removeEventListener('change', this.#recolour);
    clearTimeout(this.#timer);
    this.#seen = false;
    this.#round++; // whatever is on its way arrives for nothing
  }

  attributeChangedCallback(name, before, value) {
    if (before === value || !this.isConnected) return;
    if (name === 'width') this.#fit(this.#picture);
    else this.#restart();
  }

  #query() { return query((name) => this.getAttribute(name), this.#dark.matches); }
  #recolour = () => { if (this.getAttribute('mode') === 'auto') this.#restart(); };

  /** Several attributes set in a row make one new picture. */
  #restart() {
    if (this.#queued) return;
    this.#queued = true;
    queueMicrotask(async () => {
      this.#queued = false;
      if (!this.isConnected) return;
      const round = ++this.#round;
      this.#now = null;
      this.#asked = 0;
      const shape = await shapeOf(this.getAttribute('theme'));
      if (round !== this.#round) return;
      this.#shape = shape;
      if (!this.#picture) { // something to hold the place
        const blank = this.#fit(new Image());
        blank.style.visibility = 'hidden'; // or browsers draw a frame around it
        this.#show(blank);
      }
      this.#draw();
      this.#look();
    });
  }

  /** Runs when the widget comes into view or leaves it, and when the tab does. */
  #look = () => {
    clearTimeout(this.#timer);
    if (!this.#seen || document.hidden || !this.#round) return;
    this.#timer = setTimeout(this.#ask, Math.max(0, this.#asked + wait(this.#now) - Date.now()));
  };

  #ask = async () => {
    const round = this.#round, away = this.#asked && Date.now() - this.#asked > 2 * EVERY;
    this.#asked = Date.now();
    try {
      const now = { ...(await load(`/api/now-playing?${this.#query()}`)), at: Date.now() };
      if (round !== this.#round) return;
      // The first picture was drawn a moment ago, and browsers stop the clock in pictures out of view.
      const fresh = !this.#now && Date.now() - this.#drawn < 5000;
      const other = this.#now && (now.title !== this.#now.title || now.artist !== this.#now.artist);
      if (away || (!fresh && changed(this.#now, now))) this.#draw(other);
      this.#now = now;
      const url = link(now.url);
      if (url) this.#link.href = url; else this.#link.removeAttribute('href');
      this.#picture.alt = describe(now);
    } catch {
      if (round !== this.#round) return;
      if (Date.now() - this.#drawn > 60_000) this.#draw(); // a picture always comes, even when data does not
    }
    this.#look();
  };

  /** Swaps in a new picture once it is ready to be seen. */
  async #draw(flows = false) {
    const round = this.#round, turn = ++this.#pictures, ask = this.#query(), shape = this.#shape;
    this.#drawn = Date.now();
    if (turn > 1) ask.set('v', turn); // the same address would bring back the old picture
    const picture = this.#fit(new Image(), shape);
    picture.crossOrigin = 'anonymous'; // no cookies
    picture.referrerPolicy = 'no-referrer';
    picture.src = `${HOME}/api/spotify?${ask}`;
    try { await picture.decode(); } catch { return; }
    if (round !== this.#round || turn !== this.#pictures) return;
    picture.alt = describe(this.#now);
    this.#show(picture, flows, shape);
  }

  #fit(picture, { size } = this.#shape) {
    if (picture) [picture.width, picture.height] = room(size, this.getAttribute('width'));
    return picture;
  }

  #show(picture, flows, shape) {
    this.#picture = picture;
    swap(this.#link, picture, flows, shape?.size, shape?.cover);
  }
}

if (globalThis.customElements && !customElements.get('now-playing')) customElements.define('now-playing', NowPlaying);
