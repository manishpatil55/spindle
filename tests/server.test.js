import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { start } from '../app/dev.js';
import { Files } from '../app/files.js';
import { Player } from '../app/player.js';
import { page, serve } from '../app/server.js';
import { COVER } from './fake-spotify.js';

const files = new Files(mkdtempSync(join(tmpdir(), 'spindle-'))), shared = [];
const child = { on() { return this; }, stdout: new (await import('node:stream')).PassThrough(), stdin: { on() {}, write: () => assert.fail('the player was told something') }, kill() {} };
const player = new Player({ files, start: () => child });
player.open();
player.take(JSON.stringify({ state: 'playing', title: 'Night Bus', artist: 'The Late Shift', app: 'com.spotify.client', player: 'Spotify', duration_ms: 200_000, progress_ms: 1000, cover: COVER.toString('base64') }));
let quits = 0;
const opened = [];
const app = await serve({ open: (one) => opened.push(one.id), player, files, port: 0, quit: () => quits++, share: { status: () => ({ on: shared.at(-1) || false }), turn: async (on) => shared.push(on) } });
const home = `http://127.0.0.1:${app.port}`;
after(() => app.close());

/** fetch() will not let a test set Host or Origin, so this asks by hand. */
const ask = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((done, fail) => {
  const req = request(`${home}${path}`, { method, headers }, (res) => {
    let text = '';
    res.on('data', (part) => (text += part)).on('end', () => done({ status: res.statusCode, headers: res.headers, text }));
  });
  req.on('error', fail);
  req.end(body);
});
const post = (path, value, headers = {}) => ask(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof value === 'string' ? value : JSON.stringify(value) });

test('draws what this computer is playing, and serves its cover', async () => {
  assert.match((await ask('/api/spotify?theme=vinyl')).text, /Night Bus/);
  const now = JSON.parse((await ask('/api/now-playing')).text), cover = await ask(now.art);
  assert.equal(cover.headers['content-type'], 'image/png');
  assert.equal((await ask('/api/cover/../../etc/passwd')).status, 404);
  assert.equal((await ask('/api/cover/0000000000000000')).status, 404);
});
test('answers this computer only: not other sites, nor names that point here', async () => {
  assert.equal((await ask('/api/now-playing', { headers: { Host: 'evil.example' } })).status, 403);
  assert.equal((await ask('/api/now-playing', { headers: { Host: `localhost:${app.port}` } })).status, 200);
  assert.equal((await post('/api/desk', { look: 'theme=vinyl' }, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/desk', { look: 'theme=vinyl' }, { Origin: 'null' })).status, 403);
  assert.equal((await ask('/api/now-playing')).headers['access-control-allow-origin'], undefined);
  assert.equal((await ask('/api/desk')).text, '[]');
});
test('only shows music: there is no way to control the player', async () => {
  for (const what of ['toggle', 'next', 'previous']) assert.equal((await post('/api/control', { do: what }, { Origin: home })).status, 405);
});
test('refuses nonsense and floods', async () => {
  assert.equal((await post('/api/desk', '{"look":')).status, 400);
  assert.equal((await post('/api/desk', 'null')).status, 400);
  assert.equal((await post('/api/desk', 'x'.repeat(200_000))).status, 413);
});
test('keeps the desktop widgets', async () => {
  const [one] = JSON.parse((await post('/api/desk', { look: 'theme=vinyl&mode=light&evil=%3Cscript%3E' })).text);
  assert.equal(one.look, 'theme=vinyl&mode=light');
  assert.deepEqual(opened, [one.id]);
  assert.deepEqual([one.x, one.y, one.scale, one.front], [null, null, 1, false]);
  const [moved] = JSON.parse((await post('/api/desk', { id: one.id, x: 40.4, y: -9e9, scale: 99, front: true, look: 'theme=candle' })).text);
  assert.equal(opened.length, 1);
  assert.deepEqual([moved.x, moved.scale, moved.front, moved.look], [40, 3, true, 'theme=candle']);
  const [small] = JSON.parse((await post('/api/desk', { id: one.id, scale: 0.1 })).text);
  assert.ok(small.scale * 24 >= 21); // Spotify's logo may not be smaller
  await post('/api/desk', { id: one.id, scale: 3 });
  assert.ok(Math.abs(moved.y) <= 100_000);
  assert.equal((await post('/api/desk', { id: 'nope', x: 1 })).status, 404);
  assert.deepEqual(files.load('desk.json', []), [moved]);
  assert.deepEqual(JSON.parse((await post('/api/desk', { id: one.id, gone: true })).text), []);
});
/** Waits for something to come true, at most 5 seconds. A busy computer takes longer than a quiet one. */
async function until(ready) { for (let i = 0; i < 250 && !ready(); i++) await new Promise((done) => setTimeout(done, 20)); }
test('tells listeners about changes and sound', async () => {
  const got = [];
  const req = request(`${home}/api/listen`, (res) => res.on('data', (part) => got.push(String(part))));
  req.on('error', () => {});
  req.end();
  await until(() => /event: now/.test(got.join('')) && /event: desk/.test(got.join('')));
  assert.match(got.join(''), /event: now\ndata: \{.*Night Bus/);
  assert.match(got.join(''), /event: desk\ndata: \[/);
  assert.equal((await post('/api/sound', { bands: Array(16).fill(0.5) })).status, 204);
  assert.equal((await post('/api/sound', { bands: 'loud' })).status, 400);
  player.take(JSON.stringify({ state: 'paused', title: 'Second', artist: 'B', app: 'spotify', progress_ms: 0, duration_ms: 1 }));
  await until(() => /event: now\ndata: \{.*Second/.test(got.join('')));
  assert.match(got.join(''), /event: sound\ndata: \[50,50/);
  assert.match(got.join(''), /event: now\ndata: \{.*Second/);
  req.destroy();
});
test('many widgets can listen at once, each over a connection of its own', async () => {
  const pages = await Promise.all(Array.from({ length: 24 }, () => new Promise((done, fail) => {
    const page = Object.assign(new WebSocket(`ws://127.0.0.1:${app.port}/api/listen`), { got: [] });
    page.onmessage = ({ data }) => { page.got.push(JSON.parse(data)); if (page.got.length === 2) done(page); };
    page.onerror = fail;
  })));
  assert.deepEqual(pages[23].got.map(([kind]) => kind), ['desk', 'now']);
  const long = 'Ж'.repeat(400); // longer than the shortest kind of message
  player.take(JSON.stringify({ state: 'playing', title: long, artist: 'B', app: 'spotify', duration_ms: 1 }));
  await until(() => pages.every((page) => page.got.at(-1)[1].title === long));
  for (const page of pages) assert.equal(page.got.at(-1)[1].title, long);
  await Promise.all(pages.map((page) => new Promise((done) => { page.onclose = ({ wasClean }) => done(assert.ok(wasClean)); page.close(); })));
});
test('no other site can listen', async () => {
  const knock = (headers, path = '/api/listen') => new Promise((done) => request(`${home}${path}`, { headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': 13, 'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', ...headers } }, (res) => done(res.resume().statusCode)).on('upgrade', (res, socket) => { socket.destroy(); done(res.headers['sec-websocket-accept']); }).on('error', () => done('closed')).end());
  assert.equal(await knock({}), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo='); // the example in RFC 6455
  assert.equal(await knock({ Origin: home }), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
  assert.equal(await knock({ Origin: 'https://evil.example' }), 'closed');
  assert.equal(await knock({ Origin: 'null' }), 'closed');
  assert.equal(await knock({ Host: 'evil.example' }), 'closed');
  assert.equal(await knock({}, '/api/quit'), 'closed');
});
test('says what it can do, and turns sharing on only when told', async () => {
  const about = JSON.parse((await ask('/api/app')).text);
  assert.equal(about.player, '');
  assert.equal(about.share.on, false);
  await post('/api/share', { on: true });
  await post('/api/share', { on: 'yes' });
  assert.deepEqual(shared, [true]);
});
test('serves the pages, and nothing outside them', async () => {
  assert.match((await ask('/widget/')).headers['content-type'], /text\/html/);
  for (const path of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/package.json', '/%', '/nope']) assert.notEqual((await ask(path)).status, 200, path);
  // Decoded twice, these once led to any file on the disk.
  for (const path of ['/%252e%252e/package.json', '/%252e%252e/LICENSE%3F.js', '/%252e%252e/LICENSE%23.js', '/widget/%252e%252e/%252e%252e/package.json', '/widget/index.html%3F']) assert.equal((await ask(path)).status, 404, path);
});
test('the preview for developers answers this computer only', async () => {
  const preview = await start(0);
  const status = (Host) => new Promise((done, fail) => request(`http://127.0.0.1:${preview.address().port}/`, { headers: { Host } }, (res) => done(res.resume().statusCode)).on('error', fail).end());
  assert.equal(await status(`127.0.0.1:${preview.address().port}`), 200);
  assert.equal(await status('evil.example'), 403);
  preview.close();
});
test('stops when asked, but not by another site', async () => {
  assert.equal((await post('/api/quit', {}, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/quit', {})).status, 200);
  await new Promise((done) => setTimeout(done, 80));
  assert.equal(quits, 1);
});

test('the Turntable page opens', () => {
  for (const path of ['/turntable/', '/turntable']) {
    const answer = page(path);
    assert.deepEqual([answer.status, answer.headers.get('Content-Type')], [200, 'text/html; charset=utf-8'], path);
  }
  for (const path of ['/widgets/v4/', '/nothing.js', '/../package.json', '/..%2fpackage.json']) assert.equal(page(path).status, 404, path);
});
