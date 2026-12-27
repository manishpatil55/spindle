// The app's own address, for this computer only. See docs/how-it-works.md for what it answers.
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { extname, posix } from 'node:path';
import { asset } from '../src/assets.js';
import { themes } from '../src/draw.js';
import { isPng } from '../src/picture.js';
import { site } from '../src/web.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const LOOKS = ['theme', 'mode', 'background_color', 'border_color', 'show', 'demo'];
const BODY = 100_000;
const SMALL = 0.875; // Spotify's logo is 24 in every theme and may not be drawn under 21

const plain = (text, status = 200) => new Response(text, { status });

export function page(path) {
  try {
    let name = posix.normalize(decodeURIComponent(path));
    if (!Object.hasOwn(TYPES, extname(name))) name = posix.join(name, 'index.html');
    if (!/^[\w./-]+$/.test(name) || name.includes('..')) return plain('Not found', 404); // a % left here would be decoded again
    return new Response(asset(`public${name}`), { headers: { 'Content-Type': TYPES[extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-cache' } });
  } catch {
    return plain('Not found', 404);
  }
}

/** Keeps only the settings a widget has. */
function tidy(look) {
  const asked = new URLSearchParams(String(look).slice(0, 500)), kept = new URLSearchParams();
  for (const name of LOOKS) if (/^[\w#-]{1,40}$/.test(asked.get(name) || '')) kept.set(name, asked.get(name));
  if (!Object.hasOwn(themes, kept.get('theme'))) kept.set('theme', 'dynamic');
  return String(kept);
}

const within = (value, low, high) => Math.min(Math.max(value, low), high);

async function read(incoming) {
  const parts = [];
  let size = 0;
  for await (const part of incoming) {
    if ((size += part.length) <= BODY) parts.push(part);
  }
  if (size > BODY) return { status: 413 };
  try {
    const value = JSON.parse(Buffer.concat(parts));
    return value && typeof value === 'object' ? { value } : { status: 400 };
  } catch {
    return { status: 400 };
  }
}

/** One message to a page over its WebSocket (RFC 6455). */
function frame(text, kind = 1) {
  const data = Buffer.from(text), head = Buffer.alloc(data.length < 126 ? 2 : 4);
  head[0] = 0x80 | kind;
  if (data.length < 126) head[1] = data.length;
  else {
    if (data.length > 65_535) throw new Error('Too long for one message');
    head[1] = 126;
    head.writeUInt16BE(data.length, 2);
  }
  return Buffer.concat([head, data]);
}
const CLOSE = 8, PING = 9;

/** Starts the app's server. Port 0 takes any free one. `open` shows a new desktop widget. Answers {port, close}. */
export async function serve({ player, files, port, about = () => ({}), share, account, quit = () => {}, open = () => {} }) {
  const draw = site({ source: player, open: false }), listeners = new Set(), pages = new Set();
  let desk = files.load('desk.json', []), home = [];

  const send = (outgoing, event, data) => outgoing.write(`event: ${event}\ndata: ${data}\n\n`);
  const say = (event, data) => { // data is JSON already
    for (const listener of listeners) send(listener, event, data);
    const message = pages.size && frame(`["${event}",${data}]`);
    for (const page of pages) page.write(message);
  };
  const tell = (event, value) => say(event, JSON.stringify(value));
  const now = async () => (await draw(new Request('http://spindle/api/now-playing'))).text();
  const quiet = player.on(async (kind, value) => {
    if (!listeners.size && !pages.size) return;
    if (kind === 'sound') return tell('sound', value.map((level) => Math.round(level * 100)));
    if (kind === 'now') say('now', await now());
  });

  function changeDesk(want) {
    const place = (value, old) => (Number.isFinite(value) ? Math.round(within(value, -100_000, 100_000)) : old);
    const apply = (one) => ({ id: one.id, look: want.look === undefined ? one.look : tidy(want.look), x: place(want.x, one.x), y: place(want.y, one.y), scale: Number.isFinite(want.scale) ? within(want.scale, SMALL, 3) : one.scale, front: typeof want.front === 'boolean' ? want.front : one.front });
    if (!want.id) desk = [...desk, apply({ id: randomUUID().slice(0, 8), look: 'theme=dynamic', x: null, y: null, scale: 1, front: false })].slice(-24);
    else if (!desk.some((one) => one.id === want.id)) return false;
    else desk = want.gone ? desk.filter((one) => one.id !== want.id) : desk.map((one) => (one.id === want.id ? apply(one) : one));
    files.save('desk.json', desk);
    if (!want.id) open(desk.at(-1));
    tell('desk', desk);
    return true;
  }

  const posts = {
    '/api/desk': (want) => (changeDesk(want) ? Response.json(desk) : plain('No such widget', 404)),
    '/api/sound': (want) => (player.hear(want.bands) ? new Response(null, { status: 204 }) : plain('Not sixteen levels', 400)),
    '/api/quit': () => {
      setTimeout(quit, 50); // after the answer is out
      return Response.json({ ok: true });
    },
    '/api/account': async (want) => {
      if (want.reload) { await account.reload(); return Response.json(account.status()); }
      if (want.listenbrainz !== undefined) return (await account.diary(String(want.listenbrainz).trim())) ? Response.json(account.status()) : plain('That is not a ListenBrainz name.', 400);
      if (want.token !== undefined) {
        const wrong = await account.write(String(want.token));
        return wrong ? plain(wrong, 400) : Response.json(account.status());
      }
      if (want.on === false) account.off();
      const address = want.on === false ? '' : account.start(String(want.id).trim());
      return address === null ? plain('That is not a Client ID. It has 32 letters and numbers.', 400) : Response.json({ ...account.status(), address });
    },
    '/api/share': async (want) => {
      if (typeof want.on !== 'boolean') return plain('Say on: true or on: false', 400);
      await share.turn(want.on);
      return Response.json(share.status());
    },
  };

  async function answer(incoming, url) {
    if (!home.includes(incoming.headers.host)) return plain('Only for this computer', 403);
    const path = url.pathname, { method } = incoming, { origin } = incoming.headers;
    if (method === 'POST' && posts[path]) {
      if (origin && !home.includes(origin.replace(/^http:\/\//, ''))) return plain('Not from another site', 403);
      const { status, value } = await read(incoming);
      return status ? plain('Not what was expected', status) : posts[path](value);
    }
    if (method !== 'GET' && method !== 'HEAD') return plain('Not possible here', 405);
    if (path === '/api/app') return Response.json({ ...about(), player: player.name, share: share.status(), account: account?.status() });
    if (path === '/callback' && account) {
      await account.finish(url.searchParams);
      return new Response(null, { status: 302, headers: { Location: '/' } });
    }
    if (path === '/api/desk') return Response.json(desk);
    if (posts[path]) return plain('Send a POST', 405);
    if (path.startsWith('/api/cover/')) {
      const cover = await player.cover(path);
      return cover ? new Response(cover, { headers: { 'Content-Type': isPng(cover) ? 'image/png' : 'image/jpeg', 'Cache-Control': 'max-age=86400' } }) : plain('Not found', 404);
    }
    return path.startsWith('/api/') ? draw(new Request(url)) : page(path);
  }

  const server = createServer(async (incoming, outgoing) => {
    try {
      const url = new URL(incoming.url, 'http://127.0.0.1');
      if (url.pathname === '/api/listen' && home.includes(incoming.headers.host)) {
        outgoing.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        listeners.add(outgoing);
        outgoing.on('close', () => listeners.delete(outgoing)).on('error', () => {});
        send(outgoing, 'desk', JSON.stringify(desk));
        return send(outgoing, 'now', await now());
      }
      const response = await answer(incoming, url);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error(error);
      if (!outgoing.headersSent) outgoing.writeHead(500);
      outgoing.end();
    }
  });
  // Pages listen over WebSockets: a browser allows only six ordinary connections to one address.
  server.on('upgrade', async (incoming, socket) => {
    const { host, origin, 'sec-websocket-key': key } = incoming.headers;
    if (incoming.url !== '/api/listen' || !key || !home.includes(host) || (origin && !home.includes(origin.replace(/^http:\/\//, '')))) return socket.destroy();
    const accept = createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.on('error', () => {}).on('close', () => pages.delete(socket)).on('data', (data) => { if ((data[0] & 15) === CLOSE) socket.end(frame('', CLOSE)); }); // pages have nothing else to say
    socket.write(frame(`["desk",${JSON.stringify(desk)}]`));
    socket.write(frame(`["now",${await now()}]`));
    pages.add(socket);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, '127.0.0.1', resolve));
  port = server.address().port;
  home = [`127.0.0.1:${port}`, `localhost:${port}`];
  desk.forEach(open);
  const beat = setInterval(() => {
    for (const listener of listeners) listener.write(': still here\n\n');
    for (const page of pages) page.write(frame('', PING));
  }, 10_000);

  return {
    port,
    close() {
      quiet();
      clearInterval(beat);
      tell('bye', true);
      for (const listener of listeners) listener.end();
      for (const page of pages) page.end(frame('', CLOSE));
      server.close();
      server.closeAllConnections();
    },
  };
}
