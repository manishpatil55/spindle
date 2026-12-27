import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { account } from '../app/account.js';
import { Files } from '../app/files.js';
import { Player } from '../app/player.js';
import { serve } from '../app/server.js';
import { ListenBrainz } from '../src/listenbrainz.js';
import { site } from '../src/web.js';
import { COVER, fakeClock } from './fake-spotify.js';

const listen = (name = 'Night Bus', over = {}, listened_at) => ({ listened_at, track_metadata: { track_name: name, artist_name: 'The Late Shift', release_name: 'Last Stop', additional_info: { duration_ms: 200000, music_service: 'spotify.com', spotify_id: 'https://open.spotify.com/track/abc123', ...over } } });
const START = 1_800_000_000;

function open() {
  const fake = { on: null, plays: [], status: 200, cover: 'https://image-cdn-ak.spotifycdn.com/image/x', calls: [] }, clock = fakeClock();
  fake.fetch = async (url, options = {}) => {
    fake.calls.push(url);
    if (!options.signal) throw new Error(`no time limit set for ${url}`);
    const { hostname, pathname } = new URL(url);
    if (hostname === 'open.spotify.com') return Response.json({ thumbnail_url: fake.cover });
    if (hostname !== 'api.listenbrainz.org') return fake.bare ? new Response('', { status: 504 }) : new Response(COVER);
    if (fake.status !== 200) return Response.json({ error: 'x' }, { status: fake.status });
    if (fake.wait) await fake.wait;
    return Response.json({ payload: { listens: pathname.endsWith('playing-now') ? (fake.on ? [fake.on] : []) : fake.plays } });
  };
  return { fake, clock, source: new ListenBrainz({ name: 'some one', fetch: fake.fetch, clock }) };
}
function desk() {
  const box = open(), files = new Files(mkdtempSync(join(tmpdir(), 'spindle-'))), waits = [], changes = [];
  const player = new Player({ files, clock: box.clock, start: () => assert.fail('not started here') });
  player.on((kind) => changes.push(kind));
  const make = () => account({ player, files, home: 'http://127.0.0.1:7833', fetch: box.fake.fetch, clock: box.clock, pause: (ask, ms) => { waits.push({ ask, ms }); } });
  return { ...box, files, player, waits, changes, make, mine: make(), again: () => { box.clock.tick(10); return waits.pop().ask(); } };
}

test('shows the song that is on, with the cover from Spotify and no invented position', async () => {
  const { fake, source } = open();
  fake.on = listen();
  assert.deepEqual(await source.now(), { state: 'playing', title: 'Night Bus', artist: 'The Late Shift', album: 'Last Stop', url: 'https://open.spotify.com/track/abc123', art: fake.cover, duration: 0, progress: 0, playedAt: null, app: 'spotify' });
  assert.ok(fake.calls.some((url) => url.endsWith('/user/some%20one/playing-now')));
});
test('shows the last song when none is on, and nothing for a new member', async () => {
  const { fake, source, clock } = open();
  assert.deepEqual(await source.now(), { state: 'off' });
  fake.plays = [listen('Newest', {}, START), listen('Older', {}, START - 300)];
  clock.tick(60);
  const now = await source.now();
  assert.deepEqual([now.state, now.title, now.playedAt], ['last', 'Newest', START * 1000]);
});
test('lists recent and favourite songs', async () => {
  const { fake, source } = open();
  fake.plays = ['A', 'A', 'B', 'C', 'B', 'B'].map((name, i) => listen(name, {}, START - i));
  assert.deepEqual((await source.recent(9)).map((p) => p.title), ['A', 'B', 'C', 'B']);
  assert.deepEqual((await source.top(2)).map((p) => p.title), ['B', 'A']);
});
test('follows only real Spotify links and covers, whatever a listen claims', async () => {
  for (const spotify_id of ['javascript:alert(1)', 'https://evil.example/track/abc', 'https://open.spotify.com/track/a?x=https://evil.example']) {
    const { fake, source } = open();
    fake.on = listen('X', { spotify_id });
    const now = await source.now();
    assert.deepEqual([now.url, now.art], [null, null]);
    assert.ok(fake.calls.every((url) => url.startsWith('https://api.listenbrainz.org/')));
  }
  const { fake, source } = open();
  [fake.on, fake.cover] = [listen(), 'http://169.254.169.254/secret'];
  assert.equal((await source.now()).art, null);
});
test('other players in the diary show too, with a cover from the open archive', async () => {
  const { fake, source } = open();
  fake.on = listen('X', { music_service: 'youtube.com', spotify_id: null });
  fake.on.track_metadata.mbid_mapping = { caa_id: 5, caa_release_mbid: 'r-1' };
  const now = await source.now();
  assert.deepEqual([now.app, now.url, now.art], [null, null, 'https://coverartarchive.org/release/r-1/5-250.jpg']);
});
test('a wrong name and a refusal say what they are; an outage keeps the song', async () => {
  const { fake, source, clock } = open();
  fake.on = listen();
  await source.now();
  clock.tick(60);
  fake.status = 503;
  assert.equal((await source.now()).title, 'Night Bus');
  const other = open();
  other.fake.status = 404;
  await assert.rejects(other.source.now(), { code: 'no_such_user' });
  other.fake.status = 429;
  await assert.rejects(other.source.now(), { code: 'rate_limited' });
  const calls = other.fake.calls.length;
  await assert.rejects(other.source.now(), { code: 'rate_limited' });
  assert.equal(other.fake.calls.length, calls, 'it waits before asking again');
});
test('the website draws it, in every kind of answer', async () => {
  const { fake, source, clock } = open();
  fake.on = listen();
  fake.plays = [listen('Earlier Song', {}, START)];
  const get = (path) => site({ source, clock, log: assert.fail })(new Request(`https://spindle.example${path}`));
  for (const look of ['dynamic', 'vinyl', 'glass', 'morning']) assert.match(await (await get(`/api/spotify?theme=${look}`)).text(), /Night Bus/);
  assert.match(await (await get('/api/spotify?theme=dynamic&show=top')).text(), /<svg/);
  const data = await (await get('/api/spotify?format=json')).json();
  assert.deepEqual([data.is_playing, data.title, data.progress_ms, data.duration_ms], [true, 'Night Bus', null, null]);
  assert.deepEqual(await (await get('/api/health')).json(), { ok: true });
});
test('the app follows a name, tells of each song once, and remembers it', async () => {
  const { mine, make, fake, player, changes, again, waits, files } = desk();
  fake.on = listen();
  assert.equal(await mine.diary('some one'), true);
  await again(); await again();
  assert.equal(changes.length, 1);
  const now = await player.now();
  assert.deepEqual([now.state, now.title, now.app], ['playing', 'Night Bus', 'spotify']);
  assert.deepEqual(Buffer.from(await player.cover(now.art)), COVER);
  fake.on = listen('Next Song', { spotify_id: 'https://open.spotify.com/track/next' });
  await again();
  assert.equal((await player.now()).title, 'Next Song');
  assert.equal(waits.at(-1).ms, 10_000);
  assert.deepEqual(files.load('spotify.json'), { listenbrainz: 'some one' });
  assert.equal(make().status().listenbrainz, 'some one');
  mine.off();
  assert.equal(mine.status().on, false);
});
test('the app shows the last song of the diary until one is on', async () => {
  const { mine, fake, player, again, changes } = desk();
  fake.plays = [listen('Earlier Song', {}, START - 600)];
  await mine.diary('someone');
  const now = await player.now();
  assert.deepEqual([now.state, now.title, now.url], ['last', 'Earlier Song', 'https://open.spotify.com/track/abc123']);
  const told = changes.length;
  await again();
  assert.equal(changes.length, told);
  assert.equal((await player.recent(9)).length, 1);
});
test('a cover that loads late is still shown', async () => {
  const { mine, fake, player, again } = desk();
  [fake.plays, fake.bare] = [[listen('Earlier Song', {}, START - 600)], true];
  await mine.diary('someone');
  assert.equal((await player.now()).art, null);
  fake.bare = false;
  await again();
  assert.deepEqual(Buffer.from(await player.cover((await player.now()).art)), COVER);
});
test('asks for the current and the earlier songs at the same time, because it is slow', async () => {
  const { fake, source } = open();
  let go;
  fake.wait = new Promise((done) => { go = done; });
  const now = source.now();
  await new Promise(setImmediate);
  assert.equal(fake.calls.length, 2);
  go();
  assert.equal((await now).state, 'off');
});
test('the page connects a name, and hears about a wrong one', async (t) => {
  const { mine, files, player, fake } = desk();
  const app = await serve({ player, files, port: 0, account: mine, share: { status: () => ({}) } });
  t.after(() => app.close());
  const post = (value) => fetch(`http://127.0.0.1:${app.port}/api/account`, { method: 'POST', body: JSON.stringify(value) });
  for (const name of ['', '  ', 'a/b', 'a?b', 'x'.repeat(65)]) assert.equal((await post({ listenbrainz: name })).status, 400);
  fake.status = 404;
  assert.match((await (await post({ listenbrainz: 'nobody' })).json()).problem, /no member/);
  fake.status = 200;
  const said = await (await post({ listenbrainz: ' someone ' })).json();
  assert.deepEqual([said.on, said.listenbrainz, said.problem], [true, 'someone', null]);
});
