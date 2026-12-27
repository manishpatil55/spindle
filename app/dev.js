// The website on this computer, with nothing playing, so the invented songs take turns: node app/dev.js
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { demo } from '../src/demo.js';
import { site } from '../src/web.js';
import { page } from './server.js';

export async function start(port) {
  const answer = site({ source: demo('night-bus', 'off', Date.now) });
  const server = createServer(async (incoming, outgoing) => {
    const own = ['127.0.0.1', 'localhost'].some((name) => incoming.headers.host === `${name}:${server.address().port}`);
    const url = new URL(incoming.url, 'http://127.0.0.1');
    const response = !own ? new Response('Only for this computer', { status: 403 }) : url.pathname.startsWith('/api/') ? await answer(new Request(url)) : page(url.pathname);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  return server;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) console.log(`http://127.0.0.1:${(await start(5050)).address().port}`);
