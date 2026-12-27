import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Spotify } from '../src/spotify.js';
import { themes } from '../src/themes/index.js';
import { site } from '../src/web.js';
import { fakeClock, fakeSpotify, history, playing, track } from './fake-spotify.js';

function open(env = {}) {
  const fake = fakeSpotify(), clock = fakeClock();
  const source = new Spotify({ id: 'id', secret: 'secret', refresh: 'refresh', fetch: fake.fetch, clock });
  const answer = site({ source, clock, env, log: () => {} });
  return { fake, clock, get: (path) => answer(new Request(`https://widgets.test${path}`)) };
}
const label = async (answer) => (await answer.text()).match(/aria-label="([^"]*)"/)[1];

test('draws the current song', async () => {
  const { fake, get } = open();
  fake.now = [200, playing(track())];
  const answer = await get('/api/spotify');
  assert.equal(answer.status, 200);
  assert.equal(answer.headers.get('Content-Type'), 'image/svg+xml; charset=utf-8');
  assert.match(await label(answer), /Night Bus/);
});

// This is what broke the live site: a picture that answers 500 shows up as a broken image.
test('a broken login still gives a picture', async () => {
  for (const token of [[400, { error: 'invalid_grant' }], [400, { error: 'invalid_client' }], [503]]) {
    const { fake, get } = open();
    fake.token = token;
    const answer = await get('/api/spotify');
    assert.equal(answer.status, 200);
    assert.match(await label(answer), /Nothing playing/);
  }
});
test('an unexpected answer still gives a picture', async () => {
  const { fake, get, clock } = open();
  fake.now = [200, { item: { album: null, artists: [{}] }, is_playing: true }];
  assert.equal((await get('/api/spotify')).status, 200);
  clock.tick(60);
  fake.now = [204];
  fake.recent = [200, { items: [{ track: null }] }];
  assert.equal((await get('/api/spotify?theme=board')).status, 200);
});

test('JSON keeps the shape the portfolio reads', async () => {
  const { fake, get } = open();
  fake.now = [200, playing(track({ artists: [{ name: 'A' }, { name: 'B' }] }))];
  const answer = await get('/api/spotify?format=json'), data = await answer.json();
  assert.equal(answer.headers.get('Access-Control-Allow-Origin'), '*');
  const { is_playing, title, artist, art, url, progress_ms, duration_ms } = data;
  assert.deepEqual({ is_playing, title, artist, art, url, progress_ms, duration_ms }, {
    is_playing: true, title: 'Night Bus', artist: 'A, B', art: 'https://i.scdn.co/image/300',
    url: 'https://open.spotify.com/track/abc123', progress_ms: 50_000, duration_ms: 200_000,
  });
  assert.deepEqual(Object.keys(data.colors).sort(), ['accent', 'body', 'ink', 'on_pop', 'pop', 'second', 'soft']);
  assert.equal((await (await get('/api/now-playing')).json()).title, 'Night Bus');
});
test('a picture in a README can lead to the song', async () => {
  const { fake, get, clock } = open(), where = async () => { const answer = await get('/api/spotify?format=open'); return [answer.status, answer.headers.get('Location')]; };
  fake.now = [200, playing(track())];
  assert.deepEqual(await where(), [302, 'https://open.spotify.com/track/abc123']);
  clock.tick(60);
  fake.now = [200, playing(track({ external_urls: { spotify: 'javascript:alert(1)' } }))];
  assert.deepEqual(await where(), [302, 'https://open.spotify.com/']);
  clock.tick(60);
  fake.now = [503];
  assert.equal((await where())[0], 302);
});
test('JSON reports a problem as 503', async () => {
  const { fake, get } = open();
  fake.token = [400, { error: 'invalid_grant' }];
  const answer = await get('/api/spotify?format=json');
  assert.equal(answer.status, 503);
  assert.equal(answer.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal((await answer.json()).error, 'login_expired');
});

test('health says what to do, without leaking secrets', async () => {
  const { fake, get } = open();
  assert.deepEqual(await (await get('/api/health')).json(), { ok: true });
  const broken = open();
  broken.fake.token = [400, { error: 'invalid_grant' }];
  const said = await (await broken.get('/api/health')).text();
  assert.match(said, /spindle connect-spotify/);
  assert.ok(!said.includes('refresh') && !said.includes('"secret"'));
});
test('health warns before the login runs out', async () => {
  const { get } = open({ SPOTIFY_CONNECTED_ON: '2026-08-01' }); // the test clock says 15 January 2027
  assert.equal((await (await get('/api/health')).json()).login_days_left, 13);
});

test('colours cannot carry code, and work without a hash', async () => {
  const { fake, get } = open();
  fake.now = [200, playing(track())];
  for (const name of ['background_color', 'border_color']) {
    const svg = await (await get(`/api/spotify?${name}=${encodeURIComponent('red}</style><script>alert(1)</script>"')}`)).text();
    assert.ok(!svg.includes('<script') && svg.includes('Night Bus'));
  }
  const svg = await (await get('/api/spotify?background_color=8b0000&border_color=fff')).text();
  assert.ok(svg.includes('#8b0000') && svg.includes('#ffffff'));
});
test('an unknown theme gives the dynamic one', async () => {
  const { fake, get } = open();
  fake.now = [200, playing(track())];
  assert.equal(await (await get('/api/spotify?theme=__proto__')).text(), await (await get('/api/spotify?theme=dynamic')).text());
});
test('the board lists recent songs, or top ones', async () => {
  const { fake, get } = open();
  fake.recent = [200, history(track({ name: 'First' }), track({ name: 'Second' }))];
  assert.match(await label(await get('/api/spotify?theme=board')), /First.*Second/);
  assert.match(await label(await get('/api/spotify?theme=board&show=top')), /Favourite/);
});
test('the board shows recent songs when the login cannot read top ones', async () => {
  const { fake, get } = open();
  fake.top = [403, { error: { message: 'Insufficient client scope' } }];
  assert.match(await label(await get('/api/spotify?theme=board&show=top')), /Recently played: Earlier Song/);
});
test('demo songs need no Spotify', async () => {
  const { fake, get } = open();
  fake.down = true;
  for (const theme of ['card', 'board']) assert.match(await label(await get(`/api/spotify?demo=night-bus&theme=${theme}`)), /Night Bus/);
  assert.match((await (await get('/api/spotify?demo=night-bus&format=json')).json()).art, /^data:image\/png/);
});
test('the picture of an example song is always the same, so it can be kept', async () => {
  let at = 1_000_000;
  const get = (path) => site({ source: null, clock: () => at })(new Request(`http://spindle${path}`)), first = await get('/api/spotify?demo=tiger&theme=card');
  for (const name of Object.keys(themes)) {
    const path = `/api/spotify?demo=tiger&theme=${name}`, before = await (await get(path)).text();
    at += 12_345;
    assert.equal(before, await (await get(path)).text(), name);
  }
  assert.equal(first.headers.get('Cache-Control'), 'max-age=3600');
  const early = await (await get('/api/now-playing?demo=tiger')).json();
  at += 10_000;
  const later = await get('/api/now-playing?demo=tiger');
  assert.equal((await later.clone().json()).progress_ms - early.progress_ms, 10_000);
  assert.match(later.headers.get('Cache-Control'), /no-cache/);
});
test('lists the themes for the gallery', async () => {
  const list = await (await open().get('/api/themes')).json();
  assert.deepEqual(list.find((t) => t.id === 'card').size, [370, 120]);
  assert.ok(list.every((t) => t.name && t.group && t.about));
});
test('GitHub always asks for a new picture, which cannot run scripts', async () => {
  const { headers } = await open().get('/api/spotify');
  assert.match(headers.get('Cache-Control'), /no-cache/);
  assert.equal(headers.get('Vercel-CDN-Cache-Control'), 'max-age=5');
  assert.match(headers.get('Content-Security-Policy'), /default-src 'none'/);
});
