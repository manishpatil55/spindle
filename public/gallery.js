// The gallery. On the website it shows the themes; in the app it also puts them on the desktop.
import { follow } from '/listen.js';
import { swap } from '/wash.js';

const $ = (id) => document.getElementById(id);
const EXAMPLES = ['night-bus', 'slow-elevator', 'tiger', 'salt-flats'], TURN = 9000, ASK = 15_000; // milliseconds
// Until the first release, from its code. After it: `brew install manishpatil55/tap/spindle && spindle`,
// and on Windows `irm https://raw.githubusercontent.com/manishpatil55/spindle/main/app/windows/install.ps1 | iex`.
const CODE = 'git clone https://github.com/manishpatil55/spindle.git; cd spindle; npm install; node app/cli.js';
const INSTALL = {
  mac: [CODE, 'Needs Node 22 or later, and Apple\'s command line tools: xcode-select --install.'],
  windows: [CODE, 'Paste it into PowerShell. Needs Git and Node 22 or later.'],
  linux: [CODE, 'Needs Git, Node 22 or later, and playerctl or systemd, which most desktops have.'],
};
const form = $('options');
const get = (address) => fetch(address).then((answer) => answer.json());
const post = (address, value) => fetch(address, { method: 'POST', body: JSON.stringify(value) }).then((answer) => (answer.ok ? answer.json() : Promise.reject(answer)));

const themes = await get('/api/themes');
let app = await get('/api/app').catch(() => null); // only the app on your own computer answers this
let theme = themes[0].id, place = app ? 'desktop' : 'readme', desk = [];
const local = Boolean(app);

/** The settings that differ from the defaults, in a fixed order. */
function look(name = theme, mode = form.elements.mode.value) {
  const query = new URLSearchParams({ theme: name }), { ground, background_color: colour, show } = form.elements;
  if (mode === 'light') query.set('mode', mode);
  if (ground.value) query.set('background_color', ground.value === 'none' ? 'none' : colour.value.slice(1));
  if (themes.find((t) => t.id === name).lists && show.value === 'top') query.set('show', 'top');
  return query;
}

const safe = (text) => text.replaceAll('&', '&amp;');
const snippets = {
  readme(site, share) {
    const address = (mode) => { const query = look(theme, mode); if (share) query.set('from', share); return `${site}/api/spotify?${query}`; };
    const mode = form.elements.mode.value, song = `${site}/api/spotify?format=open${share ? `&from=${share}` : ''}`; // Spotify wants every widget to lead back to the song
    if (mode !== 'auto') return `[![What I'm listening to](${address(mode)})](${song})`;
    return `<a href="${safe(song)}">\n<picture>\n  <source media="(prefers-color-scheme: light)" srcset="${safe(address('light'))}">\n  <img alt="What I'm listening to" src="${safe(address('dark'))}">\n</picture>\n</a>`;
  },
  website(site, share) {
    const query = look(), mode = form.elements.mode.value, tag = [`theme="${theme}"`];
    if (share) tag.push(`from="${share}"`);
    if (mode !== 'dark') tag.push(`mode="${mode}"`);
    if (query.has('background_color')) tag.push(`background="${query.get('background_color')}"`);
    if (query.has('show')) tag.push('show="top"');
    return `<script type="module" src="${site}/embed.js"></script>\n<now-playing ${tag.join(' ')}></now-playing>`;
  },
};

function drawBench() {
  const chosen = themes.find((t) => t.id === theme), on = desk.filter((one) => new URLSearchParams(one.look).get('theme') === theme);
  $('name').textContent = chosen.name;
  $('about').textContent = chosen.about;
  $('show').hidden = !chosen.lists;
  form.elements.background_color.hidden = form.elements.ground.value !== 'colour';
  document.querySelectorAll('.item').forEach((item) => item.setAttribute('aria-pressed', item.dataset.theme === theme));
  document.querySelectorAll('[data-place]').forEach((tab) => tab.setAttribute('aria-selected', tab.dataset.place === place));
  let code = '', say = '', go = 'Copy', stop = false;
  if (place === 'desktop') {
    if (!local) [code, say] = [INSTALL[system][0], 'Install Spindle, and put any theme on your desktop from its own copy of this page.'];
    else if (!app.desk) [code, say] = [`${location.origin}/widget/?${look()}`, 'Open this address in its own window to keep the widget on your desktop.'];
    else [say, go] = [app.platform !== 'darwin' ? 'It opens in a small window of its own. Put it anywhere: it comes back there.' : on.length ? 'It is on your desktop. Drag it anywhere, and right-click it for size and more.' : 'Drag it anywhere, and right-click it for size and more.', on.length ? 'Take off desktop' : 'Put on desktop'];
  } else if (local && !app.share.on) {
    say = 'READMEs and websites cannot reach your computer, so Spindle sends the song you are playing to its website and gives you a public address. Only music is sent, from now on, never videos. You can stop at any time.';
    go = 'Turn on sharing';
  } else {
    code = snippets[place](local ? app.share.address : location.origin, local ? app.share.id : '');
    if (local) stop = true;
    say = local ? app.share.problem?.fix || 'Sharing is on: anyone with this address can see what you play.' : place === 'readme' ? 'This shows the music of whoever runs this site. Install Spindle to show yours.' : '';
  }
  $('code').hidden = !code;
  $('code').textContent = code;
  $('say').textContent = say;
  $('go').textContent = go;
  $('stop').hidden = !stop;
  $('go').dataset.act = go;
}

let stamp = 0; // when the pictures last went out of date
function address(name) {
  const mode = form.elements.mode.value, query = look(name, mode === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : mode);
  if (example) query.set('demo', example); // always the same picture, so the browser may keep it
  else query.set('t', stamp);
  return `/api/spotify?${query}`;
}

/** `flows` when the song is another one, and the big picture should turn into it. */
async function drawItems(flows = false) {
  stamp = Date.now();
  await drawHero(flows); // the big one goes first, and has the browser to itself while it changes
  inView.forEach(drawItem);
}

let heroes = 0;
async function drawHero(flows = false) {
  const mine = ++heroes, picture = new Image();
  picture.alt = '';
  picture.src = address(theme);
  await picture.decode().catch(() => {});
  const { size, cover } = themes.find(({ id }) => id === theme);
  if (mine !== heroes) return;
  const box = $('hero');
  box.style.setProperty('--middle', `${Math.min(560, box.clientWidth, (400 * size[0]) / size[1]) / 2}px`); // where the light shines
  const shelves = $('shelves'), before = shelves.getBoundingClientRect().top, swapped = swap(box, picture, flows, size, cover);
  if (before < innerHeight / 2) scrollBy({ top: shelves.getBoundingClientRect().top - before, behavior: 'instant' }); // on a phone a tall one needs more room: the shelves stay where you are looking
  await swapped;
}

// The others are drawn when they can be seen, and not before.
const inView = new Set(), watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) inView.add(target); else inView.delete(target);
    if (isIntersecting && song !== null) drawItem(target);
  }
}, { rootMargin: '300px' });
function drawItem(item) {
  const picture = item.firstElementChild, next = address(item.dataset.theme);
  if (picture.getAttribute('src') !== next) picture.src = next;
}

function paint(now) {
  if (!now?.colors) return;
  const parts = { wall: 'pop', 'on-wall': 'on_pop', body: 'body', ink: 'ink', soft: 'soft', accent: 'accent' };
  for (const [name, key] of Object.entries(parts)) document.documentElement.style.setProperty(`--${name}`, now.colors[key]);
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('tuned')));
}

// The page shows what is playing. While nothing is, example songs take turns, so that it always
// shows what the widgets do: change with every song.
const examples = EXAMPLES.map((slug) => [slug, () => get(`/api/now-playing?demo=${slug}`)]);
let example = '', song = null, turns = 0;

function show(now) {
  const mine = now?.state === 'last' && (!local || app.account?.on); // a real last song is better than an example
  const on = now?.state === 'playing' || now?.state === 'paused' || mine;
  $('note').hidden = on && !mine;
  if (mine) $('note').textContent = local ? 'This is the last song you played. The next one takes over.' : 'Nothing is playing right now. This is the last song that was.';
  if (!on) {
    $('note').textContent = local ? app.problem || `These are example songs. ${app.account?.on ? 'Play Spotify on any device' : 'Connect your Spotify'}, and your music takes over.` : 'Nothing is playing here right now, so these are example songs.';
    if (!turns) { turns = setInterval(turn, TURN); turn(); }
    return;
  }
  clearInterval(turns);
  const before = song;
  [turns, example, song] = [0, '', `${now.title}\n${now.artist}`];
  paint(now);
  link();
  drawItems(before !== null && before !== song);
}

async function turn() {
  if (document.hidden && example) return;
  const [slug, load] = examples[0], now = await load().catch(() => null);
  if (!turns || !now) return; // the real music is back
  examples.push(examples.shift());
  const before = song;
  [example, song] = [slug, slug];
  paint(now);
  link();
  drawItems(before !== null);
}

const link = () => { $('turntable').search = example ? `?demo=${example}` : ''; drawScreen(); };

// The Turntable itself, running small. It starts when it is nearly in view, and starts again only
// when your music takes over from the examples, or the other way round.
let near = false;
function drawScreen() {
  const kind = example ? 'example' : 'own', screen = $('screen');
  if (!near || song === null || screen.dataset.kind === kind) return;
  screen.dataset.kind = kind;
  const frame = document.createElement('iframe');
  [frame.title, frame.src] = ['The Turntable', $('turntable').href];
  screen.replaceChildren(frame);
}
new IntersectionObserver(([{ isIntersecting }], self) => { if (isIntersecting) { near = true; self.disconnect(); drawScreen(); } }, { rootMargin: '400px' }).observe($('screen'));

/** The website asks now and then; the app says so by itself. */
let shown = '';
async function ask() {
  setTimeout(ask, ASK);
  if (document.hidden && shown) return;
  const now = await get('/api/now-playing').catch(() => null), key = `${now?.state}\n${now?.title}\n${now?.artist}`;
  if (key !== shown) show(now);
  shown = key;
}

// ---- Drawing the page

const groups = [...new Set(themes.map((t) => t.group))];
for (const group of groups) {
  const id = `kind-${group.toLowerCase().replace(/\W+/g, '-')}`, section = document.createElement('section'), shelf = document.createElement('div'), title = document.createElement('h2'), link = document.createElement('a');
  [link.href, link.textContent, title.textContent] = [`#${id}`, group, group];
  [section.id, section.className, shelf.className] = [id, 'group', 'shelf'];
  $('groups').append(link);
  for (const { id: name, name: words, size } of themes.filter((t) => t.group === group)) {
    const item = document.createElement('button'), img = new Image(...size), label = document.createElement('span'), tag = document.createElement('b');
    [item.type, item.className, img.alt, tag.textContent] = ['button', 'item', '', words];
    label.append(tag);
    img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size[0]}" height="${size[1]}"/>`)}`; // keeps the place
    item.dataset.theme = name;
    item.append(img, label);
    shelf.append(item);
    watcher.observe(item);
  }
  section.append(title, shelf);
  $('shelves').append(section);
}
// The row of kinds marks the one you are looking at.
const spot = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    const one = document.querySelector(`.groups [href="#${target.id}"]`);
    if (!isIntersecting) { one.removeAttribute('aria-current'); continue; }
    one.setAttribute('aria-current', 'true');
    $('groups').scrollTo({ left: one.offsetLeft - $('groups').clientWidth / 2 + one.offsetWidth / 2 });
  }
}, { rootMargin: '-30% 0px -69% 0px' });
document.querySelectorAll('.group').forEach((section) => spot.observe(section));
let system = /Win/.test(navigator.platform) ? 'windows' : /Linux/.test(navigator.platform) ? 'linux' : 'mac';
function drawInstall() {
  [$('command').textContent, $('after').textContent] = INSTALL[system];
  document.querySelectorAll('[data-system]').forEach((tab) => tab.setAttribute('aria-selected', tab.dataset.system === system));
  drawBench();
}

// ---- What the buttons do

async function copy(button, from) {
  const before = button.textContent;
  try {
    await navigator.clipboard.writeText(from.textContent);
    button.textContent = 'Copied';
  } catch {
    getSelection().selectAllChildren(from);
    button.textContent = 'Selected';
  }
  setTimeout(() => (button.textContent = before), 1600);
}
document.querySelector('.get .tabs').addEventListener('click', ({ target }) => { if (target.dataset.system) { system = target.dataset.system; drawInstall(); } });
$('copy-command').addEventListener('click', () => copy($('copy-command'), $('command')));
$('shelves').addEventListener('click', ({ target }) => { const item = target.closest('.item'); if (item) { theme = item.dataset.theme; drawHero(); drawBench(); } });
$('places').addEventListener('click', ({ target }) => { if (target.dataset.place) { place = target.dataset.place; drawBench(); } });
form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('change', () => { drawBench(); drawItems(); });
$('go').addEventListener('click', async () => {
  const { act } = $('go').dataset;
  if (act === 'Copy') return copy($('go'), $('code'));
  try {
    if (act === 'Turn on sharing') app.share = await post('/api/share', { on: true });
    if (act === 'Put on desktop') desk = await post('/api/desk', { look: String(look()) });
    if (act === 'Take off desktop') for (const one of desk.filter((w) => new URLSearchParams(w.look).get('theme') === theme)) desk = await post('/api/desk', { id: one.id, gone: true });
    drawBench();
  } catch (answer) {
    $('say').textContent = (await answer.text?.()) || 'That did not work. Is Spindle still running?';
  }
});

$('stop').addEventListener('click', async () => {
  $('stop').disabled = true;
  app.share = await post('/api/share', { on: false }).catch(() => app.share);
  $('stop').disabled = false;
  drawBench();
  if (app.share.problem) $('say').textContent = app.share.problem.fix;
});

/** Spotify's account, for music that plays on another device. */
function drawAccount() {
  const { on, id, listenbrainz, writes, redirect, problem } = app.account;
  $('linked').hidden = !on;
  $('linked-say').textContent = on ? problem || (listenbrainz ? `Following ${listenbrainz} on ListenBrainz` : 'Your Spotify is connected') : '';
  $('writes').hidden = !writes;
  $('write').hidden = !listenbrainz || writes || /no member/.test(problem || '');
  $('link').hidden = on && !/Connect again|Client ID|no member/.test(problem || '');
  $('link').open ||= !$('link').hidden;
  if (listenbrainz) $('free').open = true; // the way that is in use
  $('redirect').textContent = redirect;
  $('connect').elements.id.value ||= id;
  $('diary').elements.name.value ||= listenbrainz || '';
  $('link-say').textContent = '';
  if (!on && problem) $('link-say').textContent = problem;
}
$('copy-redirect').addEventListener('click', () => copy($('copy-redirect'), $('redirect')));
$('unlink').addEventListener('click', async () => { app.account = await post('/api/account', { on: false }).catch(() => app.account); drawAccount(); });
$('diary').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('link-say').textContent = 'Asking ListenBrainz';
  try {
    app.account = await post('/api/account', { listenbrainz: event.target.elements.name.value });
    drawAccount();
  } catch (answer) {
    $('link-say').textContent = (await answer.text?.()) || 'That did not work. Is Spindle still running?';
  }
});
$('token').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('write-say').textContent = 'Asking ListenBrainz';
  try {
    app.account = await post('/api/account', { token: event.target.elements.token.value });
    event.target.reset();
    [$('write').open, $('write-say').textContent] = [false, ''];
    drawAccount();
  } catch (answer) {
    $('write-say').textContent = (await answer.text?.()) || 'That did not work. Is Spindle still running?';
  }
});
$('unwrite').addEventListener('click', async () => { app.account = await post('/api/account', { token: '' }).catch(() => app.account); drawAccount(); });
$('connect').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    location.href = (await post('/api/account', { id: event.target.elements.id.value })).address; // to Spotify, and back here
  } catch (answer) {
    $('link-say').textContent = (await answer.text?.()) || 'That did not work. Is Spindle still running?';
  }
});

if (local) {
  if (app.account) drawAccount(); else $('link').hidden = true; // an app from before this page
  $('get').hidden = true;
  $('now').hidden = false;
  follow((kind, value) => {
    if (kind === 'desk') { desk = value; drawBench(); }
    if (kind !== 'now') return;
    $('now-state').textContent = { playing: 'Playing', paused: 'Paused', last: 'Last played', off: 'Nothing playing yet' }[value.state];
    [$('now-title').textContent, $('now-artist').textContent] = [value.title || 'Play Spotify on any device', value.artist || ''];
    show(value);
  });
}
drawInstall();
if (!local) ask();
