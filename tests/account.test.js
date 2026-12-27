import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { account } from '../app/account.js';
import { Files } from '../app/files.js';
import { Player } from '../app/player.js';
import { serve } from '../app/server.js';
import { COVER, fakeClock, fakeSpotify, playing, track } from './fake-spotify.js';

const ID = 'ab'.repeat(16), HOME = 'http://127.0.0.1:7833';

function open({ files = new Files(mkdtempSync(join(tmpdir(), 'spindle-'))) } = {}) {
  const fake = fakeSpotify(), clock = fakeClock(), sent = [], waits = [], changes = [];
  const get = (url, options) => { if (options.body) sent.push({ headers: options.headers || {}, ...Object.fromEntries(options.body) }); return fake.fetch(url, options); };
  fake.token = [200, { access_token: 'token-1', refresh_token: 'refresh-1', expires_in: 3600 }];
  const player = new Player({ files, clock, start: () => assert.fail('not started here') });
  player.on((kind) => changes.push(kind));
  const mine = account({ player, files, home: HOME, fetch: get, clock, pause: (ask, ms) => { waits.push({ ask, ms }); } });
  const computer = (value) => player.take(JSON.stringify({ title: 'On the computer', artist: 'Someone', app: 'com.apple.Music', progress_ms: 1000, duration_ms: 100_000, ...value }));
  return { mine, player, files, fake, clock, sent, waits, changes, computer, again: () => { clock.tick(4); return waits.pop().ask(); } };
}
async function connect(box) {
  const asked = new URL(box.mine.start(ID)).searchParams;
  await box.mine.finish(new URLSearchParams({ code: 'the-code', state: asked.get('state') }));
  return asked;
}

test('logs in without a secret, and follows the account', async () => {
  const box = open(), { mine, player, sent, files, fake } = box;
  fake.now = [200, playing(track())];
  const asked = await connect(box);
  assert.equal(asked.get('redirect_uri'), `${HOME}/callback`);
  assert.equal(asked.get('scope'), 'user-read-currently-playing');
  assert.equal(sent[0].code, 'the-code');
  assert.equal(createHash('sha256').update(sent[0].code_verifier).digest('base64url'), asked.get('code_challenge'));
  assert.ok(sent.every((one) => one.client_id === ID && !one.client_secret && !one.headers.Authorization));
  const now = await player.now();
  assert.deepEqual([now.state, now.title, now.progress, now.app, now.url], ['playing', 'Night Bus', 50_000, 'spotify', 'https://open.spotify.com/track/abc123']);
  assert.deepEqual(Buffer.from(await player.cover(now.art)), COVER);
  if (process.platform !== 'win32') assert.equal(statSync(files.path('spotify.json')).mode & 0o777, 0o600);
  assert.deepEqual(mine.status(), { on: true, id: ID, listenbrainz: '', writes: false, redirect: `${HOME}/callback`, problem: null });
});
test('a reply that belongs to no login is ignored', async () => {
  const { mine, sent, clock } = open();
  await mine.finish(new URLSearchParams({ code: 'x', state: 'undefined' }));
  const address = mine.start(ID), state = new URL(address).searchParams.get('state');
  await mine.finish(new URLSearchParams({ code: 'x', state: 'other' }));
  clock.tick(3600);
  await mine.finish(new URLSearchParams({ code: 'x', state }));
  assert.equal(sent.length, 0);
  assert.equal(mine.start('javascript:alert(1)'), null);
});
test('each new token is kept, and used after a restart', async () => {
  const box = open();
  let count = 1;
  box.fake.token = () => [200, { access_token: `token-${count}`, refresh_token: `refresh-${count++}`, expires_in: 3600 }];
  await connect(box);
  assert.equal(box.files.load('spotify.json').refresh, 'refresh-2');
  box.mine.stop();
  const later = open({ files: box.files });
  await later.mine.begin();
  assert.equal(later.sent[0].refresh_token, 'refresh-2');
});
test('says something only when something changed', async () => {
  const box = open();
  box.fake.now = () => [200, playing(track(), 50_000 + box.clock.time - 1_800_000_000_000)];
  await connect(box);
  for (let i = 0; i < 5; i++) await box.again();
  assert.equal(box.changes.length, 1);
  box.fake.now = [200, playing(track({ name: 'Next Song' }), 0)];
  await box.again();
  assert.equal((await box.player.now()).title, 'Next Song');
  assert.equal(box.waits.at(-1).ms, 3100);
  box.fake.now = [204];
  await box.again();
  assert.notEqual((await box.player.now()).state, 'playing');
});
test('the one that plays is shown, and the account when both do', async () => {
  const box = open(), { player, computer, clock, fake } = box, title = async () => { const now = await player.now(); return `${now.state} ${now.title}`; };
  computer({ state: 'paused' });
  fake.now = [200, playing(track())];
  await connect(box);
  assert.equal(await title(), 'playing Night Bus');
  computer({ state: 'off' });
  assert.equal(await title(), 'playing Night Bus');
  computer({ state: 'playing' });
  assert.equal(await title(), 'playing Night Bus');
  clock.tick(10);
  fake.now = [200, playing(track(), 65_000, false)];
  await box.again();
  assert.equal(await title(), 'playing On the computer');
  assert.equal((await player.now()).progress, 15_000, 'as far as it has got meanwhile');
  computer({ state: 'paused' });
  assert.equal(await title(), 'paused On the computer');
  computer({ state: 'off' });
  assert.equal(await title(), 'paused Night Bus');
  computer({ state: 'paused' });
  box.mine.off();
  assert.equal(await title(), 'paused On the computer');
  assert.ok(!existsSync(box.files.path('spotify.json')));
  assert.equal(box.mine.status().on, false);
});
test('disconnecting deletes the songs that the account told, and leaves the others', async () => {
  const box = open(), { player, computer, clock } = box, titles = async () => (await player.recent(9)).map((p) => p.title);
  computer({ state: 'playing' });
  clock.tick(60);
  computer({ state: 'off' });
  box.fake.now = [200, playing(track())];
  await connect(box);
  clock.tick(60);
  box.fake.now = [200, playing(track({ name: 'Next Song' }))];
  await box.again();
  assert.deepEqual(await titles(), ['Night Bus', 'On the computer']);
  clock.tick(60);
  box.mine.off();
  assert.deepEqual(await titles(), ['On the computer']);
  assert.deepEqual(box.files.load('history.json').map((p) => p.title), ['On the computer']);
});
test('the silence here does not still a song on the phone', async () => {
  const box = open(), quiet = JSON.stringify({ bands: Array(16).fill(0) });
  box.fake.now = [200, playing(track())];
  await connect(box);
  box.player.take(quiet);
  assert.ok(!box.changes.includes('sound'));
  box.computer({ state: 'playing' });
  box.player.take(quiet);
  assert.ok(!box.changes.includes('sound'), 'another song');
  box.computer({ state: 'playing', title: 'Night Bus' });
  box.player.take(quiet);
  assert.ok(box.changes.includes('sound'));
});
test('a login from the terminal has its secret, and is taken up at once', async () => {
  const box = open();
  box.fake.now = [200, playing(track())];
  box.files.save('spotify.json', { id: ID, secret: 'hush', refresh: 'from-terminal' });
  await box.mine.reload();
  assert.equal((await box.player.now()).title, 'Night Bus');
  assert.match(box.sent[0].headers.Authorization, /^Basic /);
  assert.equal(box.sent[0].client_id, undefined);
  assert.doesNotMatch(JSON.stringify(box.mine.status()), /hush|terminal/);
});
test('an ended login says so and stops asking; an outage does not', async () => {
  const box = open();
  await connect(box);
  box.fake.down = true;
  box.clock.tick(3600);
  await box.again();
  assert.match(box.mine.status().problem, /did not answer/);
  box.fake.down = false;
  box.fake.token = [400, { error: 'invalid_grant' }];
  await box.again();
  assert.match(box.mine.status().problem, /Connect again/);
  assert.equal(box.waits.length, 0);
});
test('a blocked app is told why, asks rarely, and starts by itself once Spotify allows it', async () => {
  const box = open();
  box.fake.now = [403, { error: { status: 403, message: 'Active premium subscription required for the owner of the app.' } }];
  await connect(box);
  assert.match(box.mine.status().problem, /owner.*Premium/);
  assert.equal(box.waits.at(-1).ms, 60_000);
  box.fake.now = [200, playing(track())];
  await box.again();
  assert.equal(box.mine.status().problem, null);
  assert.equal((await box.player.now()).title, 'Night Bus');
  assert.equal(box.waits.at(-1).ms, 3100);
});
test('the page connects through the app, and never sees the token', async (t) => {
  const box = open();
  const app = await serve({ player: box.player, files: box.files, port: 0, account: box.mine, share: { status: () => ({}) } });
  t.after(() => app.close());
  const home = `http://127.0.0.1:${app.port}`, post = (value, headers) => fetch(`${home}/api/account`, { method: 'POST', body: JSON.stringify(value), headers });
  assert.equal((await post({ id: 'nonsense' })).status, 400);
  assert.equal((await post({ id: ID }, { Origin: 'https://evil.example' })).status, 403);
  const { address } = await (await post({ id: ` ${ID} ` })).json();
  const back = await fetch(`${home}/callback?code=c&state=${new URL(address).searchParams.get('state')}`, { redirect: 'manual' });
  assert.deepEqual([back.status, back.headers.get('location')], [302, '/']);
  const about = await (await fetch(`${home}/api/app`)).text();
  assert.match(about, /"on":true/);
  assert.doesNotMatch(about, /refresh-1/);
  assert.equal((await (await post({ on: false })).json()).on, false);
});
