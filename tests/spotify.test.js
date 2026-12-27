import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Problem } from '../src/source.js';
import { Spotify } from '../src/spotify.js';
import { fakeClock, fakeSpotify, history, playing, track } from './fake-spotify.js';

function setup(over = {}) {
  const fake = fakeSpotify(), clock = fakeClock();
  Object.assign(fake, over);
  return { fake, clock, spotify: new Spotify({ id: 'client', secret: 'secret', refresh: 'refresh', fetch: fake.fetch, clock }) };
}
const fails = (promise, code) => assert.rejects(promise, (e) => e instanceof Problem && e.code === code);

test('reads the song that is playing', async () => {
  const { spotify } = setup({ now: [200, playing(track({ artists: [{ name: 'A' }, { name: 'B' }] }))] });
  assert.deepEqual(await spotify.now(), {
    state: 'playing', title: 'Night Bus', artist: 'A, B', album: 'Last Stop', art: 'https://i.scdn.co/image/300',
    url: 'https://open.spotify.com/track/abc123', duration: 200000, progress: 50000, playedAt: null, app: 'spotify',
  });
});
test('a paused song is not reported as playing', async () => {
  assert.equal((await setup({ now: [200, playing(track(), 1, false)] }).spotify.now()).state, 'paused');
});
test('falls back to the most recent song', async () => {
  const now = await setup({ recent: [200, history(track({ name: 'Newest' }), track({ name: 'Older' }))] }).spotify.now();
  assert.deepEqual([now.state, now.title, now.playedAt], ['last', 'Newest', Date.UTC(2026, 11, 25, 10)]);
});
test('a podcast is not music, so the last song stays', async () => {
  const episode = { type: 'episode', name: 'How lifts work', duration_ms: 9, images: [], show: { name: 'Everyday Machines' } };
  const now = await setup({ now: [200, playing(episode)], recent: [200, history(track({ name: 'Newest' }))] }).spotify.now();
  assert.deepEqual([now.state, now.title], ['last', 'Newest']);
});
test('an advert falls back to the last song', async () => {
  assert.equal((await setup({ now: [200, playing(null)] }).spotify.now()).state, 'last');
});
test('a new account with no history is off', async () => {
  assert.equal((await setup({ recent: [200, { items: [] }] }).spotify.now()).state, 'off');
});
test('songs with one cover, no cover or no link', async () => {
  const album = { name: 'x', images: [{ url: 'https://i.scdn.co/image/640', width: 640 }] };
  assert.equal((await setup({ now: [200, playing(track({ album }))] }).spotify.now()).art, 'https://i.scdn.co/image/640');
  const bare = await setup({ now: [200, playing(track({ album: { images: [] }, external_urls: {} }))] }).spotify.now();
  assert.deepEqual([bare.art, bare.url], [null, null]);
});
for (const [name, token, code] of [
  ['an expired login', [400, { error: 'invalid_grant' }], 'login_expired'],
  ['wrong keys', [400, { error: 'invalid_client' }], 'bad_credentials'],
  ['an outage', [503], 'unreachable'],
  ['too many requests', [429], 'rate_limited'],
]) test(`names ${name}`, () => fails(setup({ token }).spotify.now(), code));
test('says when the keys are missing', () => fails(new Spotify({}).now(), 'not_set_up'));
test('a dead network is a problem, not a crash', () => fails(setup({ down: true }).spotify.now(), 'unreachable'));
test('the access token is reused until it runs out', async () => {
  const { spotify, fake, clock } = setup();
  await spotify.now(); clock.tick(60); await spotify.now();
  assert.equal(fake.count('/api/token'), 1);
  clock.tick(3600); await spotify.now();
  assert.equal(fake.count('/api/token'), 2);
});
test('asks for a new token once when the old one is refused', async () => {
  const answers = [[401, {}], [200, playing(track())]];
  const { spotify, fake } = setup({ now: () => answers.shift() });
  assert.equal((await spotify.now()).state, 'playing');
  assert.equal(fake.count('/api/token'), 2);
});
test('a burst of visitors asks Spotify once', async () => {
  const { spotify, fake, clock } = setup({ now: [200, playing(track(), 10000)] });
  await spotify.now(); clock.tick(2);
  assert.equal((await spotify.now()).progress, 12000);
  assert.equal(fake.count('currently-playing'), 1);
});
test('keeps the last answer through a short outage, and obeys Retry-After', async () => {
  const { spotify, fake, clock } = setup({ now: [200, playing(track(), 10000)] });
  await spotify.now(); clock.tick(30);
  fake.now = [429]; fake.headers = { 'Retry-After': '20' };
  assert.equal((await spotify.now()).progress, 40000);
  const calls = fake.calls.length;
  clock.tick(10); await spotify.now();
  assert.equal(fake.calls.length, calls);
});
test('an expired login is not hidden by the last answer', async () => {
  const { spotify, fake, clock } = setup({ now: [200, playing(track())] });
  await spotify.now(); clock.tick(4000);
  fake.token = [400, { error: 'invalid_grant' }];
  await fails(spotify.now(), 'login_expired');
});
test('lists recent songs without repeating one on loop', async () => {
  const { spotify } = setup({ recent: [200, history(track({ name: 'A' }), track({ name: 'A' }), track({ name: 'B' }))] });
  assert.deepEqual((await spotify.recent(5)).map((p) => p.title), ['A', 'B']);
});
test('top songs need a permission older logins lack', () =>
  fails(setup({ top: [403, { error: { message: 'Insufficient client scope' } }] }).spotify.top(5), 'missing_permission'));
test('a cover is downloaded once, and a missing one is null', async () => {
  const { spotify, fake } = setup();
  await spotify.cover('https://i.scdn.co/image/300'); await spotify.cover('https://i.scdn.co/image/300');
  assert.equal(fake.count('i.scdn.co'), 1);
  fake.art = [404, 'gone'];
  assert.equal(await spotify.cover('https://i.scdn.co/image/64'), null);
});
