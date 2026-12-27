import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import jpeg from 'jpeg-js';
import { coverFits, idOf, inbox, newSecret, relay, showCover } from '../src/share.js';
import { memory, storeFrom, upstash } from '../src/store.js';
import { site } from '../src/web.js';
import { COVER, fakeClock } from './fake-spotify.js';

const SECRET = 'q7Rk2mXw9ZpL4vTn8sYb3cHd6fGj1aQe', COVER64 = COVER.toString('base64');
const night = (over = {}) => ({ state: 'playing', title: 'Night Bus', artist: 'The Late Shift', album: 'Last Stop', url: 'https://open.spotify.com/track/abc', duration: 200_000, progress: 50_000, app: 'spotify', ...over });

function open() {
  const clock = fakeClock(), store = memory({ clock }), songs = relay({ store, clock }), logged = [];
  const post = inbox(songs, { log: (line) => logged.push(line) });
  const view = site({ source: null, shared: (id) => songs.find(id, 'https://widgets.test'), clock, log: () => {} });
  return {
    clock, store, songs, logged,
    put: (now = night(), more = {}, address = '1.2.3.4') => songs.put({ secret: SECRET, now, ...more }, address),
    now: () => songs.find(idOf(SECRET)).now(),
    get: (path) => view(new Request(`https://widgets.test${path}`)),
    post: (body, { method = 'POST', type = 'application/json', ...headers } = {}) => post(new Request('https://widgets.test/api/share', { method, headers: { 'Content-Type': type, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })),
  };
}
const refuses = (promise, code) => assert.rejects(promise, (error) => error.code === code && Boolean(error.fix));

test('the id comes from the secret and does not give it away', () => {
  assert.match(idOf(SECRET), /^[\w-]{22}$/);
  assert.equal(idOf(SECRET), idOf(SECRET));
  assert.notEqual(idOf(newSecret()), idOf(newSecret()));
  for (const weak of [undefined, null, 7, {}, '', 'short', 'a'.repeat(40), `${SECRET}!`, `${SECRET}\n`, 'x'.repeat(5000)]) assert.throws(() => idOf(weak), { code: 'bad_secret' });
});

test('a shared song comes back, and moves on with time', async () => {
  const { put, now, clock } = open();
  assert.deepEqual(await put(), { id: idOf(SECRET), cover: false });
  clock.tick(30);
  const heard = await now();
  assert.equal(heard.title, 'Night Bus');
  assert.equal(heard.progress, 80_000);
});
test('a song that should have ended is the last one', async () => {
  const { put, now, clock } = open();
  await put();
  const started = clock();
  clock.tick(153); // a moment late is still playing
  assert.equal((await now()).state, 'playing');
  clock.tick(60);
  const heard = await now();
  assert.deepEqual([heard.state, heard.progress, heard.playedAt], ['last', 0, started + 150_000]);
});
test('a song without news for 15 minutes is the last one', async () => {
  const { put, now, clock } = open();
  await put(night({ duration: 0 }));
  clock.tick(15 * 60);
  assert.equal((await now()).state, 'playing');
  clock.tick(1);
  assert.equal((await now()).state, 'last');
});
test('everything is gone after 7 days', async () => {
  const { put, now, clock, store } = open();
  await put(night({ state: 'paused' }), { cover: COVER64 });
  clock.tick(7 * 24 * 3600 - 1);
  assert.equal((await now()).state, 'paused');
  clock.tick(2);
  await refuses(now(), 'not_shared');
  assert.deepEqual(store.keys(), []);
});
test('switching off removes everything at once, whatever the limits say', async () => {
  const { put, now, songs, store, clock } = open();
  for (let i = 0; i < 12; i++) {
    await put(night(), { cover: COVER64 });
    await songs.put({ secret: SECRET, off: true }, '1.2.3.4');
    await refuses(now(), 'not_shared');
    assert.ok(!store.keys().some((key) => /^(now|cover):/.test(key)));
    clock.tick(3);
  }
});

test('the cover stays while the song does', async () => {
  const { put, now, songs, clock } = open(), id = idOf(SECRET);
  assert.equal((await put(night(), { cover: COVER64 })).cover, true);
  clock.tick(3);
  assert.equal((await put(night({ state: 'paused' }))).cover, true);
  const { art } = await now();
  assert.deepEqual(Buffer.from(await songs.find(id).cover(art)), COVER);
  const shown = await showCover(songs, new Request(`https://widgets.test${art}`));
  assert.equal(shown.headers.get('Content-Type'), 'image/png');
  assert.match(shown.headers.get('Cache-Control'), /private/);
  clock.tick(3);
  assert.equal((await put(night({ title: 'Another' }))).cover, false);
  assert.equal((await now()).art, null);
  assert.equal((await showCover(songs, new Request(`https://widgets.test${art}`))).status, 404);
});
test('only real, small pictures are covers', async () => {
  const { put } = open();
  const huge = Buffer.from(COVER);
  huge.writeUInt32BE(30_000, 16);
  const bad = ['<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>', '<html><script>alert(1)</script>', 'GIF89a', '\x89PNG<script>', '\xff\xd8<html>'].map((s) => Buffer.from(s, 'latin1').toString('base64'));
  for (const cover of [...bad, huge.toString('base64'), Buffer.concat([COVER, Buffer.alloc(70_000)]).toString('base64'), '', 'not base64!', `data:image/png;base64,${COVER64}`, 7, {}, [COVER64]]) {
    await refuses(open().put(night(), { cover }), 'bad_cover');
  }
  assert.ok(coverFits(COVER) && !coverFits(null) && !coverFits(new Uint8Array(0)));
  await put(night(), { cover: COVER64 });
});
test('a small cover cannot keep the site busy for seconds', () => {
  const flat = jpeg.encode({ width: 8, height: 8, data: Buffer.alloc(256, 120) }, 80).data, scan = flat.indexOf(Buffer.from('ffda', 'hex'));
  const scans = (count) => Buffer.concat([flat.subarray(0, scan), ...Array(count).fill(flat.subarray(scan, -2)), flat.subarray(-2)]);
  assert.equal(coverFits(scans(10)), true);
  assert.equal(coverFits(scans(200)), false);
});

test('refuses what is not a song', async () => {
  for (const now of [null, 'song', [], {}, { state: 'dancing' }, { state: 'constructor' }, { state: 'playing' }, night({ title: {} }), night({ title: ' ' }), night({ artist: 5 }), night({ duration: '200' }), night({ progress: [] })]) await refuses(open().put(now), 'bad_song');
  for (const recent of [{}, 'x', [null], [[]], [{ title: 3 }]]) await refuses(open().put(night(), { recent }), 'bad_song');
  for (const body of ['', '[]', 'null', '7', '{', '['.repeat(100_000)]) await refuses(open().songs.put(body), 'bad_request');
  await refuses(open().songs.put({ now: night() }), 'bad_secret');
});
test('cuts long text and ignores impossible numbers', async () => {
  const { put, songs } = open();
  const text = JSON.stringify({ secret: SECRET, now: night({ title: '🎵'.repeat(900), album: 'a\u0000b\u202ec', progress: -5, tempo: 1e9, energy: 2, playedAt: 9e99 }) }).replace('"duration":200000', '"duration":1e999');
  await songs.put(text);
  const heard = await songs.find(idOf(SECRET)).now();
  assert.equal([...heard.title].length, 300);
  assert.equal(heard.album, 'a b c');
  assert.deepEqual([heard.duration, heard.progress, heard.tempo, heard.energy, heard.playedAt], [0, 0, null, null, null]);
  await refuses(put(night({ title: 'x'.repeat(130_000) })), 'too_big');
});
test('links only to places with music', async () => {
  const kept = async (url) => { const { put, now } = open(); await put(night({ url })); return (await now()).url; };
  for (const url of ['https://music.apple.com/us/song/1', 'https://kettle.bandcamp.com/track/a', 'https://music.youtube.com/watch?v=1']) assert.equal(await kept(url), url);
  for (const url of ['http://open.spotify.com/', 'javascript:alert(1)', 'https://evil.test/', 'https://open.spotify.com.evil.test/', 'https://open.spotify.com@evil.test/', 'https://me@open.spotify.com/', 'https://open.spotify.com:8443/', 'https://evil.test/open.spotify.com', 'https://a.b.bandcamp.com/', 'https://www.youtube.com/redirect?q=https://evil.test', 7, {}, null]) assert.equal(await kept(url), null, String(url));
});
test('keeps 6 recent songs, without covers or unknown fields', async () => {
  const { put, songs, store } = open();
  await put(night(), { recent: Array.from({ length: 9 }, (_, i) => ({ title: `Song ${i}`, art: 'https://evil.test/a.png', extra: 'x' })), cover: null, extra: 'x' });
  const recent = await songs.find(idOf(SECRET)).recent(20);
  assert.equal(recent.length, 6);
  assert.ok(recent.every((s) => s.art === null && !('extra' in s)));
  const [kept] = await store.run(['get', `now:${idOf(SECRET)}`]);
  assert.ok(!kept.includes('evil') && !kept.includes(SECRET));
});
test('names from the prototype change nothing', async () => {
  const { songs, now, get } = open();
  await songs.put(`{"secret":"${SECRET}","__proto__":{"off":true},"constructor":{"prototype":{"x":1}},"now":{"__proto__":{"title":"No"},"state":"playing","title":"Night Bus"}}`);
  assert.equal((await now()).title, 'Night Bus');
  assert.equal({}.x, undefined);
  for (const id of ['__proto__', 'constructor', 'toString', '', '*', '../now', 'a'.repeat(22), 'a'.repeat(9999)]) {
    await refuses(songs.find(id).now(), 'not_shared');
    const answer = await get(`/api/now-playing?from=${encodeURIComponent(id)}`);
    assert.equal(answer.status, 503);
    assert.equal((await answer.json()).error, 'not_shared');
  }
});

test('changes to one id are limited', async () => {
  const { put, clock } = open();
  await put();
  clock.tick(1);
  await refuses(put(), 'rate_limited');
  const other = open(); // starts on a whole minute
  other.clock.tick(-(other.clock() / 1000) % 60);
  let refused = 0;
  for (let i = 0; i < 45; i++) { await other.put().catch(() => refused++); if (i % 2) other.clock.tick(2); }
  assert.ok(refused >= 5);
});
test('one address can make 10 ids a day, and 120 writes a minute', async () => {
  const { songs, clock } = open();
  const from = (address) => songs.put({ secret: newSecret(), now: night() }, address);
  for (let i = 0; i < 10; i++) await from(`2001:db8:1:2::${i + 1}`); // one home, many addresses
  await refuses(from('2001:db8:1:2:ffff::9'), 'rate_limited');
  await from('2001:db8:1:3::1');
  clock.tick(24 * 3600);
  await from('2001:db8:1:2::1');
  const busy = open();
  for (let i = 0; i < 120; i++) await busy.songs.put({ secret: newSecret(), now: night() }, '5.6.7.8').catch(() => {});
  await busy.songs.put({ secret: SECRET, now: night() }, '9.9.9.9');
  busy.clock.tick(3);
  await refuses(busy.songs.put({ secret: SECRET, now: night() }, '5.6.7.8'), 'rate_limited');
});

test('widgets draw a shared song, and script in a title stays text', async () => {
  const { put, get } = open(), id = idOf(SECRET);
  await put(night({ title: '</text><script>alert(1)</script>', artist: '"><img src=x onerror=alert(1)>' }), { cover: COVER64, recent: [{ title: '<script>2</script>' }] });
  for (const theme of ['card', 'vinyl', 'board']) for (const show of ['recent', 'top']) {
    const svg = await (await get(`/api/spotify?from=${id}&theme=${theme}&show=${show}`)).text();
    assert.ok(svg.startsWith('<svg') && !/<script|<img/i.test(svg), theme);
  }
  const data = await (await get(`/api/now-playing?from=${id}`)).json();
  assert.equal(data.is_playing, true);
  assert.match(data.art, new RegExp(`^https://widgets.test/api/spotify\\?format=cover&from=${id}&v=`));
  assert.ok(data.colors.body);
});

test('over HTTP', async () => {
  const { post, logged, songs } = open();
  const good = { secret: SECRET, now: night() };
  const answer = await post(good, { 'x-forwarded-for': '1.2.3.4' });
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).id, idOf(SECRET));
  assert.equal(answer.headers.get('Access-Control-Allow-Origin'), null);
  const soon = await post(good);
  assert.equal(soon.status, 429);
  assert.ok(Number(soon.headers.get('Retry-After')) > 0);
  assert.equal((await post(good, { type: 'text/plain' })).status, 400); // what another website could send unasked
  assert.equal((await post('{')).status, 400);
  assert.equal((await post(`"${'x'.repeat(130_000)}"`)).status, 413);
  assert.equal((await post(undefined, { method: 'OPTIONS' })).status, 405);
  assert.equal((await post({ secret: SECRET }, { method: 'DELETE' })).status, 200);
  await refuses(songs.find(idOf(SECRET)).now(), 'not_shared');
  const none = await inbox(relay({ store: null }))(new Request('https://widgets.test/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(good) }));
  assert.equal(none.status, 501);
  assert.equal((await none.json()).error, 'no_storage');
  assert.deepEqual(logged, []);
});
test('nothing secret reaches an answer or the log', async () => {
  const logged = [], broken = { run: async () => { throw new Error(`failed with ${SECRET}`); } };
  const answer = await inbox(relay({ store: broken }), { log: (line) => logged.push(line) })(new Request('https://widgets.test/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: SECRET, now: night() }) }));
  assert.equal(answer.status, 500);
  assert.ok(!(await answer.text()).includes(SECRET) && !logged.join().includes(SECRET) && logged.length === 1);
});

// --- Upstash, as its documentation describes it, on this computer ---------------------------------
const redis = memory(), seen = [];
const server = createServer(async (request, response) => {
  let body = '';
  for await (const part of request) body += part;
  const say = (status, data) => { response.writeHead(status, { 'Content-Type': 'application/json' }); response.end(JSON.stringify(data)); };
  if (request.headers.authorization !== 'Bearer token') return say(401, { error: 'WRONGPASS invalid password' });
  const counts = {}, results = [];
  for (const [name, key, value, , seconds] of JSON.parse(body)) {
    seen.push(name);
    if (name === 'INCR') results.push({ result: (counts[key] = Number((await redis.run(['get', key]))[0] ?? 0) + 1) }), await redis.run(['set', key, counts[key], 60]);
    else if (name === 'GET') results.push({ result: (await redis.run(['get', key]))[0] });
    else if (name === 'SET') results.push({ result: (await redis.run(['set', key, value, seconds]))[0] });
    else if (name === 'EXPIRE') results.push({ result: (await redis.run(['keep', key, value]))[0] });
    else if (name === 'DEL') results.push({ result: (await redis.run(['drop', key]))[0] });
    else results.push({ error: `ERR unknown command, command was: ${JSON.stringify([name, key])}` });
  }
  say(request.url === '/pipeline' ? 200 : 404, results);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}`;
after(() => server.close());

test('the store speaks to Upstash', async () => {
  const store = storeFrom({ UPSTASH_REDIS_REST_URL: `${url}/`, UPSTASH_REDIS_REST_TOKEN: 'token' });
  assert.deepEqual(await store.run(['set', 'a', '1', 60], ['get', 'a'], ['count', 'n', 60], ['count', 'n', 60], ['keep', 'a', 60], ['drop', 'a'], ['get', 'a']), ['OK', '1', 1, 2, 1, 1, null]);
  assert.equal(storeFrom({}), null);
  await assert.rejects(upstash({ url, token: 'wrong' }).run(['get', 'a']), (error) => error.code === 'storage_down' && /WRONGPASS/.test(error.message) && !/wrong\b/.test(error.message));
  await assert.rejects(upstash({ url: 'http://127.0.0.1:9', token: 'x' }).run(['get', 'a']), { code: 'storage_down' });
});
test('the functions Vercel runs', async () => {
  Object.assign(process.env, { KV_REST_API_URL: url, KV_REST_API_TOKEN: 'token' });
  const share = (await import('../api/share.js')).default, spotify = (await import('../api/spotify.js')).default;
  const body = JSON.stringify({ secret: SECRET, now: night(), cover: COVER64 });
  const answer = await share.fetch(new Request('https://widgets.test/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }));
  assert.equal(answer.status, 200);
  const { id } = await answer.json(), get = (path) => spotify.fetch(new Request(`https://widgets.test${path}`));
  const data = await (await get(`/api/spotify?format=json&from=${id}`)).json();
  assert.equal(data.title, 'Night Bus');
  assert.deepEqual(Buffer.from(await (await get(data.art.replace('https://widgets.test', ''))).arrayBuffer()), COVER);
  assert.match(await (await get(`/api/spotify?from=${id}&theme=vinyl`)).text(), /Night Bus/);
  assert.equal((await (await get('/api/themes')).json()).some((t) => t.id === 'vinyl'), true);
  assert.equal((await get('/api/spotify?demo=tiger')).status, 200);
  assert.ok(seen.includes('INCR'));
});
