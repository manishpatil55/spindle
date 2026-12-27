// A stand-in for the app, to try the desktop program alone: node app/mac/test/server.mjs [port]
// Follows docs/how-it-works.md, and prints what it is told. Stops with "bye" on Ctrl-C.
import { createServer } from 'node:http';

const port = Number(process.argv[2]) || 7899, listeners = new Set();
const themes = [['disc', 'Disc', 'Hi-fi'], ['bar', 'Bar', 'Simple'], ['tall', 'Tall', 'Simple']].map(([id, name, group]) => ({ id, name, group }));
let next = 1, sounds = 0, last;
let desk = JSON.parse(process.env.DESK || '[]');

const now = () => ({ state: 'playing', title: 'Night Bus', artist: 'The Late Shift', app: 'nothing-that-runs' });
const tell = (event, value) => { for (const one of listeners) one.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`); };
const page = (look) => {
  const [w, h] = { bar: [360, 60], tall: [160, 320] }[look.get('theme')] || [220, 220], light = look.get('mode') === 'light';
  return `<!DOCTYPE html><meta charset="utf-8"><style>
    html, body { margin: 0; overflow: hidden; background: transparent }
    svg { display: block; width: 100vw } g { animation: turn 4s linear infinite; transform-origin: 50% 50% } @keyframes turn { to { transform: rotate(1turn) } }
  </style>
  <svg viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" rx="24" fill="${light ? '#f3eee4' : '#1d2338'}" fill-opacity="${look.get('background_color') === 'none' ? 0 : 1}"/>
  <g><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) * 0.38}" fill="#e2633d"/><rect x="${w / 2 - 2}" y="${h / 2 - Math.min(w, h) * 0.36}" width="4" height="${Math.min(w, h) * 0.2}" fill="#fff"/></g></svg>
  <script>
    window.frames = 0;
    requestAnimationFrame(function count() { frames++; requestAnimationFrame(count); });
    new EventSource('/api/listen').addEventListener('now', () => window.webkit?.messageHandlers.size.postMessage({ w: ${w}, h: ${h} }));
  </script>`;
};

const posts = {
  '/api/desk': (want) => {
    const { id, gone, ...changes } = want;
    if (!id) desk.push({ id: `w${next++}`, x: null, y: null, scale: 1, front: false, ...changes });
    else desk = gone ? desk.filter((one) => one.id !== id) : desk.map((one) => (one.id === id ? { ...one, ...changes } : one));
    tell('desk', desk);
    return desk;
  },
  '/api/sound': ({ bands }) => { sounds++; last = bands; tell('sound', bands.map((v) => Math.round(v * 100))); },
  '/api/quit': () => setTimeout(stop, 50),
};

const server = createServer(async (incoming, outgoing) => {
  const url = new URL(incoming.url, 'http://127.0.0.1'), path = url.pathname;
  const json = (value) => outgoing.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
  if (incoming.method === 'POST' && posts[path]) {
    let text = '';
    for await (const part of incoming) text += part;
    if (path !== '/api/sound') console.log('POST', path, text);
    return json(posts[path](JSON.parse(text)) ?? {});
  }
  if (path === '/api/listen') {
    outgoing.writeHead(200, { 'Content-Type': 'text/event-stream' });
    outgoing.write(`event: desk\ndata: ${JSON.stringify(desk)}\n\nevent: now\ndata: ${JSON.stringify(now())}\n\n`);
    listeners.add(outgoing);
    return outgoing.on('close', () => listeners.delete(outgoing));
  }
  if (path === '/api/themes') return json(themes);
  if (path === '/api/desk') return json(desk);
  if (path === '/widget/') return outgoing.writeHead(200, { 'Content-Type': 'text/html' }).end(page(url.searchParams));
  outgoing.writeHead(404).end();
});
server.listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`));
setInterval(() => { if (sounds) console.log(`${sounds / 2} sounds a second, such as`, last.join(' ')); sounds = 0; }, 2000);

function stop() {
  tell('bye', true);
  setTimeout(() => process.exit(), 100);
}
process.on('SIGINT', stop).on('SIGTERM', stop);
