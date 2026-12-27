import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { sharer } from '../app/sharer.js';
import { idOf, relay } from '../src/share.js';
import { memory } from '../src/store.js';
import { COVER } from './fake-spotify.js';

const SECRET = 'q7Rk2mXw9ZpL4vTn8sYb3cHd6fGj1aQe';
const night = (over = {}) => ({ state: 'playing', title: 'Night Bus', artist: 'The Late Shift', album: 'Last Stop', art: '/cover', url: null, duration: 200_000, progress: 0, app: 'spotify', ...over });
const video = (over = {}) => night({ title: 'How to fix a tap', artist: 'Channel', album: '', app: 'com.google.chrome', ...over });

function open(t, options = {}) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_800_000_000_000 });
  t.after(() => mock.timers.reset());
  const sent = [], site = { answer: () => [200, { id: 'x', cover: true }] };
  const send = async (url, { body, ...rest }) => {
    const said = JSON.parse(body);
    sent.push({ ...said, url, rest });
    const [status, data, headers] = await site.answer(said);
    if (!status) throw new TypeError('fetch failed');
    return Response.json(data ?? {}, { status, headers });
  };
  const share = sharer({ address: 'https://widgets.test', secret: SECRET, fetch: send, log: () => {}, ...options });
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
  // Small steps, so that what an answer sets off can happen in between.
  const pass = async (seconds) => { for (let i = 0; i < seconds * 2; i++) { mock.timers.tick(500); await settle(); } };
  const tell = async (now, more) => { share.tell({ now, ...more }); mock.timers.tick(0); await settle(); };
  return { sent, site, share, tell, pass };
}


test('sends a song once, and nothing that is not needed', async (t) => {
  const { sent, tell, pass } = open(t);
  await tell(night(), { cover: COVER, recent: [night({ title: 'Earlier', state: 'last' }), video()] });
  assert.equal(sent.length, 1);
  const [{ url, secret, now, cover, recent, rest }] = sent;
  assert.deepEqual([url, secret, now.title, cover], ['https://widgets.test/api/share', SECRET, 'Night Bus', COVER.toString('base64')]);
  assert.ok(!('art' in now) && rest.redirect === 'error' && rest.signal);
  assert.deepEqual(recent.map((song) => song.title), ['Earlier']);
  await pass(20);
  await tell(night({ progress: 21_000 }), { cover: Buffer.from(COVER) });
  await pass(5);
  assert.equal(sent.length, 1);
});
test('a pause and a seek are sent, without the cover', async (t) => {
  const { sent, tell, pass } = open(t);
  await tell(night(), { cover: COVER });
  await pass(10);
  await tell(night({ state: 'paused', progress: 10_000 }), { cover: COVER });
  await pass(5);
  await tell(night({ state: 'paused', progress: 90_000 }), { cover: COVER });
  assert.deepEqual(sent.map(({ now, cover }) => [now.state, now.progress, Boolean(cover)]), [['playing', 0, true], ['paused', 10_000, false], ['paused', 90_000, false]]);
});
test('a late cover is sent, and one the site has lost is sent again', async (t) => {
  const { sent, site, tell, pass } = open(t);
  await tell(night());
  await pass(3);
  site.answer = ({ cover }) => [200, { cover: Boolean(cover) }];
  await tell(night({ progress: 3000 }), { cover: COVER });
  await pass(3);
  await tell(night({ state: 'paused', progress: 6000 }), { cover: COVER });
  await pass(5);
  assert.deepEqual(sent.map(({ cover }) => Boolean(cover)), [false, true, false, true]);
});
test('at most one message in 2 seconds, and the latest wins', async (t) => {
  const { sent, tell, pass } = open(t);
  for (const title of ['One', 'Two', 'Three', 'Four']) await tell(night({ title }));
  assert.deepEqual(sent.map(({ now }) => now.title), ['One']);
  await pass(1.5);
  assert.equal(sent.length, 1);
  await pass(1);
  assert.deepEqual(sent.map(({ now }) => now.title), ['One', 'Four']);
  assert.equal(sent[1].now.progress, 2000); // it played on while waiting
});
test('a long song is refreshed every 5 minutes, until it ends', async (t) => {
  const { sent, tell, pass } = open(t);
  await tell(night({ duration: 700_000 }));
  await pass(299);
  assert.equal(sent.length, 1);
  await pass(2);
  assert.equal(sent.length, 2);
  assert.ok(Math.abs(sent[1].now.progress - 300_000) < 1000);
  await pass(1500);
  assert.equal(sent.length, 3);
});

test('a video looks like the end of the music', async (t) => {
  const { sent, tell, pass } = open(t);
  await tell(video());
  assert.equal(sent[0].now.state, 'off');
  await pass(3);
  await tell(night(), { cover: COVER });
  await pass(60);
  await tell(video());
  await pass(60);
  await tell(video({ title: 'Another video' }));
  await pass(5);
  assert.equal(sent.length, 3);
  assert.deepEqual([sent[2].now.state, sent[2].now.title, sent[2].now.playedAt], ['last', 'Night Bus', 1_800_000_063_000]);
  assert.ok(!JSON.stringify(sent).includes('tap'));
});
test('everything is shared when asked for', async (t) => {
  const { sent, tell } = open(t, { all: true });
  await tell(video());
  assert.equal(sent[0].now.title, 'How to fix a tap');
});
test('a cover that is too big is left out and reported', async (t) => {
  const { sent, share, tell } = open(t);
  await tell(night(), { cover: Buffer.concat([COVER, Buffer.alloc(70_000)]) });
  assert.equal(sent[0].cover, undefined);
  assert.equal(share.problem.code, 'cover_skipped');
  await share.stop();
  assert.equal(share.problem, null);
});

test('waits longer and longer while the site is away', async (t) => {
  const { sent, site, share, tell, pass } = open(t);
  site.answer = () => [0];
  await tell(night({ duration: 0 }));
  assert.equal(share.problem.code, 'unreachable');
  await pass(600);
  assert.ok(sent.length >= 6 && sent.length <= 9, String(sent.length));
  site.answer = () => [200, {}];
  await pass(301);
  assert.equal(share.problem, null);
});
test('waits as long as it is told to', async (t) => {
  const { sent, site, tell, pass } = open(t);
  site.answer = () => [429, { error: 'rate_limited', fix: 'Wait.' }, { 'Retry-After': '40' }];
  await tell(night());
  await tell(night({ title: 'Next' }));
  await pass(39);
  assert.equal(sent.length, 1);
  await pass(2);
  assert.deepEqual(sent.map(({ now }) => now.title), ['Night Bus', 'Next']);
});
test('does not repeat what was refused', async (t) => {
  const { sent, site, tell, pass } = open(t);
  site.answer = () => [400, { error: 'bad_song', fix: '…' }];
  await tell(night());
  await pass(400);
  assert.equal(sent.length, 1);
  await tell(night({ title: 'Next' }));
  assert.equal(sent.length, 2);
});
test('stop removes the songs, after any message on its way', async (t) => {
  const { sent, site, share, tell, pass } = open(t);
  let arrive;
  site.answer = ({ off }) => (off ? [200, {}] : new Promise((done) => { arrive = () => done([200, {}]); }));
  await tell(night());
  const stopped = share.stop();
  await pass(1);
  assert.equal(sent.length, 1);
  arrive();
  assert.equal(await stopped, true);
  assert.deepEqual([sent[1].off, sent[1].secret], [true, SECRET]);
  await tell(night({ title: 'After' }));
  await pass(10);
  assert.equal(sent.length, 2);
});
test('secrets only travel over https', () => {
  assert.throws(() => sharer({ address: 'http://widgets.test', secret: SECRET }));
  sharer({ address: 'http://127.0.0.1:3000', secret: SECRET });
});
test('the site understands what the app sends', async (t) => {
  const songs = {};
  const { site, share, tell, pass } = open(t);
  songs.relay = relay({ store: memory() });
  site.answer = async (said) => [200, await songs.relay.put(said, '1.2.3.4')];
  await tell(night({ tempo: 120, energy: 0.5 }), { cover: COVER, recent: [night({ title: 'Earlier', playedAt: Date.now() - 1000 })] });
  await pass(3);
  assert.equal(share.problem, null);
  const now = await songs.relay.find(idOf(SECRET)).now();
  assert.deepEqual([now.title, now.tempo, now.progress, Boolean(now.art)], ['Night Bus', 120, 3000, true]);
  await share.stop();
  await assert.rejects(songs.relay.find(idOf(SECRET)).now(), { code: 'not_shared' });
});
