import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';
import { account } from '../app/account.js';
import { diary } from '../app/diary.js';
import { Files } from '../app/files.js';
import { mayLog } from '../app/music.js';
import { Player } from '../app/player.js';
import { serve } from '../app/server.js';

const TOKEN = '01234567-89ab-cdef-0123-456789abcdef', START = 1_800_000_000;
const song = (over = {}) => ({ state: 'playing', title: 'Night Bus', artist: 'The Late Shift', album: 'Last Stop', app: 'com.apple.Music', player: 'Music', progress_ms: 0, duration_ms: 200_000, ...over });
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };

/** A pretend ListenBrainz, and a clock that is moved by hand. */
function open(t, files = new Files(mkdtempSync(join(tmpdir(), 'spindle-')))) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START * 1000 });
  t.after(() => mock.timers.reset());
  const calls = [], site = { status: 200, headers: {}, on: null, plays: [], user: 'Some One' };
  const get = async (url, options = {}) => {
    const { pathname, hostname } = new URL(url), what = pathname.replace(/^\/1\//, '');
    if (hostname !== 'api.listenbrainz.org') return new Response('', { status: 404 });
    if (what === 'validate-token') {
      calls.push({ what, options });
      if (!site.status) throw new TypeError('fetch failed');
      return Response.json(options.headers.Authorization === `Token ${TOKEN}` ? { valid: true, user_name: site.user } : { valid: false });
    }
    if (options.method !== 'POST') return Response.json({ payload: { listens: what.endsWith('playing-now') ? (site.on ? [site.on] : []) : site.plays } });
    const body = JSON.parse(options.body);
    if (site.refuses && JSON.stringify(body).includes(site.refuses)) return Response.json({}, { status: 400 });
    calls.push({ what, body, options });
    if (!site.status) throw new TypeError('fetch failed');
    return Response.json({}, { status: site.status, headers: site.headers });
  };
  const pass = async (seconds) => { for (let i = 0; i < seconds; i++) { mock.timers.tick(1000); await settle(); } };
  const make = () => diary({ token: TOKEN, here: 'this-one', version: '9.9.9', files, fetch: get });
  const plays = () => calls.filter(({ what, body }) => what === 'submit-listens' && body.listen_type !== 'playing_now').flatMap(({ body }) => body.payload.map((one) => [one.track_metadata.track_name, one.listened_at - START]));
  const said = () => calls.map(({ what, body }) => (what === 'submit-listens' ? body.listen_type : what));
  return { files, calls, site, get, pass, make, plays, said };
}

test('only a music player that ListenBrainz does not follow itself is written down', () => {
  for (const app of ['com.apple.Music', 'com.tidal.desktop', 'org.gnome.Music', 'AppleInc.AppleMusicWin_nzyj5cx40ttqa!App']) assert.ok(mayLog({ app }), app);
  for (const app of ['com.spotify.client', 'Spotify.exe', 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify', 'spotifyd', 'ncspot', 'psst', 'com.google.Chrome', 'com.apple.Safari', 'org.videolan.vlc', 'com.apple.podcasts', '', null]) assert.ok(!mayLog({ app, album: 'Last Stop' }), String(app));
  assert.ok(!mayLog({ app: 'music', player: 'Spotify' }));
});
test('says what is on, and writes the song down once half of it was heard', async (t) => {
  const { make, calls, pass, plays, said } = open(t), mine = make();
  mine.hear(song());
  await pass(10);
  assert.deepEqual(said(), ['playing_now']);
  const [{ body, options }] = calls, [{ track_metadata: about, ...rest }] = body.payload;
  assert.deepEqual(rest, {}, 'a song that is on has no time');
  assert.deepEqual(about, { artist_name: 'The Late Shift', track_name: 'Night Bus', release_name: 'Last Stop', additional_info: { media_player: 'Music', submission_client: 'Spindle', submission_client_version: '9.9.9', spindle: 'this-one', duration_ms: 200_000 } });
  assert.equal(options.headers.Authorization, `Token ${TOKEN}`);
  assert.equal(options.headers['User-Agent'], 'Spindle/9.9.9');
  assert.ok(options.redirect === 'error' && options.signal);
  await pass(88);
  assert.deepEqual(plays(), []);
  await pass(6);
  assert.deepEqual(plays(), [['Night Bus', 0]]);
  mine.hear(song({ state: 'off' }));
  await pass(10);
  assert.deepEqual(said(), ['playing_now', 'single', 'playing-now/delete']);
  assert.deepEqual(calls.at(-1).body, { client: 'Spindle' });
});
test('a long song counts after four minutes, and one of unknown length too', async (t) => {
  const { make, pass, plays } = open(t), mine = make();
  mine.hear(song({ duration_ms: 3_000_000 }));
  await pass(238);
  assert.deepEqual(plays(), []);
  await pass(6);
  mine.hear(song({ title: 'No Length', duration_ms: 0 }));
  await pass(238);
  assert.equal(plays().length, 1);
  await pass(6);
  assert.deepEqual(plays().map(([title]) => title), ['Night Bus', 'No Length']);
});
test('a pause does not count as listening, and a skipped song is not written down', async (t) => {
  const { make, pass, plays, said } = open(t), mine = make();
  mine.hear(song());
  await pass(60);
  mine.hear(song({ state: 'paused', progress_ms: 60_000 }));
  await pass(600);
  assert.deepEqual([plays(), said()], [[], ['playing_now', 'playing-now/delete']]);
  mine.hear(song({ progress_ms: 60_000 }));
  await pass(30);
  mine.hear(song({ title: 'Next Song' }));
  await pass(99);
  assert.deepEqual(plays(), []);
  await pass(6);
  assert.deepEqual(plays(), [['Next Song', 690]]);
});
test('the same song again is written down again', async (t) => {
  const { make, pass, plays } = open(t), mine = make();
  mine.hear(song());
  await pass(200);
  mine.hear(song({ progress_ms: 500 }));
  await pass(110);
  assert.deepEqual(plays(), [['Night Bus', 0], ['Night Bus', 200]]);
});
test('skipping through songs tells only of the one that stays', async (t) => {
  const { make, pass, calls } = open(t), mine = make();
  for (let i = 0; i < 6; i++) { mine.hear(song({ title: `Song ${i}` })); await pass(1); }
  await pass(10);
  assert.deepEqual(calls.map(({ body }) => body.payload[0].track_metadata.track_name), ['Song 5']);
});
test('Spotify, a browser and a song without an artist stay here', async (t) => {
  const { make, pass, calls } = open(t), mine = make();
  for (const over of [{ app: 'com.spotify.client' }, { app: 'com.google.Chrome' }, { artist: ' ' }]) { mine.hear(song(over)); await pass(120); }
  assert.deepEqual(calls, []);
});
test('while another device plays, songs are written down but not said to be on', async (t) => {
  const { make, pass, plays, said } = open(t), mine = make();
  mine.hear(song());
  await pass(10);
  mine.hold(true);
  await pass(100);
  assert.deepEqual([said(), plays()], [['playing_now', 'single'], [['Night Bus', 0]]]);
  mine.hold(false);
  await pass(5);
  assert.equal(said().at(-1), 'playing_now');
});
test('songs heard without a connection wait, also through a restart, and go together', async (t) => {
  const { make, pass, plays, site, calls } = open(t), first = make();
  site.status = 0;
  for (const title of ['One', 'Two', 'Three']) { first.hear(song({ title })); await pass(150); }
  assert.match(first.problem, /did not answer/);
  first.stop();
  await settle();
  calls.length = 0;
  site.status = 200;
  const second = make();
  second.begin();
  await pass(5);
  assert.deepEqual(calls.map(({ body }) => body.listen_type), ['import']);
  assert.deepEqual(plays(), [['One', 0], ['Two', 150], ['Three', 300]]);
  await pass(60);
  assert.equal(calls.length, 1);
  assert.equal(second.problem, null);
});
test('a refused token is explained and tried rarely, and nothing is lost', async (t) => {
  const { make, pass, site, calls, plays } = open(t), mine = make();
  site.status = 401;
  mine.hear(song());
  await pass(300);
  assert.equal(calls.length, 1);
  assert.match(mine.problem, /email/);
  site.status = 200;
  await pass(600);
  assert.equal(mine.problem, null);
  assert.deepEqual(plays(), [['Night Bus', 0]]);
});
test('one song that ListenBrainz never takes does not hold up the others', async (t) => {
  const { pass, files, make, site, plays } = open(t);
  files.save('diary.json', ['One', 'Bad', 'Two'].map((title, i) => ({ title, artist: 'A', album: '', player: 'Music', duration: 0, began: (START + i) * 1000 })));
  site.refuses = 'Bad';
  const mine = make();
  mine.begin();
  await pass(20);
  assert.deepEqual(plays(), [['One', 0], ['Two', 2]]);
  assert.deepEqual(files.load('diary.json'), []);
});
test('waits as long as ListenBrainz asks', async (t) => {
  const { make, pass, site, calls } = open(t), mine = make();
  [site.status, site.headers] = [429, { 'X-RateLimit-Reset-In': '40' }];
  mine.hear(song());
  await pass(40);
  assert.equal(calls.length, 1);
  site.status = 200;
  await pass(10);
  assert.equal(calls.length, 2);
});

// ---- Together with the account and the page

function desk(t) {
  const box = open(t), player = new Player({ files: box.files, start: () => assert.fail('not started here') });
  const make = () => account({ player, files: box.files, home: 'http://127.0.0.1:7833', fetch: box.get, version: '9.9.9' });
  const mine = make();
  t.after(() => mine.stop());
  return { ...box, player, make, mine, computer: (over) => player.take(JSON.stringify(song(over))) };
}
const echo = (spindle, name = 'Night Bus') => ({ track_metadata: { artist_name: 'The Late Shift', track_name: name, additional_info: { submission_client: 'Spindle', spindle } } });

test('a token turns it on for its own member, and its own songs do not come back', async (t) => {
  const { mine, player, computer, files, site, pass, said } = desk(t);
  assert.equal(await mine.write('nonsense!'), 'That is not a user token. Copy it from your ListenBrainz settings.');
  assert.match(await mine.write('f'.repeat(36)), /does not know/);
  assert.equal(mine.status().writes, false);
  assert.equal(await mine.write(` ${TOKEN} `), null);
  assert.deepEqual([mine.status().listenbrainz, mine.status().writes], ['Some One', true]);
  assert.ok(!JSON.stringify(mine.status()).includes(TOKEN));
  computer({ progress_ms: 5000 });
  site.on = echo(files.load('spotify.json').here);
  await pass(30);
  assert.ok(said().includes('playing_now'));
  const now = await player.now();
  assert.deepEqual([now.title, now.app, now.duration, now.progress], ['Night Bus', 'music', 200_000, 35_000]);
  computer({ state: 'paused', progress_ms: 35_000 });
  await pass(30);
  assert.equal((await player.now()).state, 'paused', 'although ListenBrainz still says it plays');
  site.on = echo('another-computer', 'On the other one');
  await pass(30);
  assert.equal((await player.now()).title, 'On the other one');
});
test('Apple Music here and Spotify on the phone: Spotify is shown, and Apple Music is still written down', async (t) => {
  const { mine, player, computer, site, pass, said, plays } = desk(t), shown = async () => { const { state, title } = await player.now(); return [state, title]; };
  await mine.write(TOKEN);
  computer();
  await pass(30);
  const before = said().length;
  site.on = { track_metadata: { artist_name: 'Two, Three', track_name: 'On the phone', additional_info: { submission_client: 'listenbrainz', music_service: 'spotify.com', duration_ms: 180_000 } } };
  await pass(100);
  assert.deepEqual(await shown(), ['playing', 'On the phone']);
  assert.deepEqual([said().slice(before), plays()], [['single'], [['Night Bus', 0]]], 'nothing is said over the song on the phone');
  site.on = null;
  await pass(20);
  assert.deepEqual([await shown(), said().at(-1)], [['playing', 'Night Bus'], 'playing_now']);
  computer({ state: 'paused' });
  await pass(20);
  assert.deepEqual(await shown(), ['paused', 'Night Bus']);
});
test('turning it off keeps following the name, and disconnecting removes the token', async (t) => {
  const { mine, make, computer, files, pass, calls, site } = desk(t);
  await mine.write(TOKEN);
  await mine.diary('some one');
  assert.equal(mine.status().writes, true, 'the same name again');
  site.status = 0;
  computer();
  await pass(120);
  assert.ok(existsSync(files.path('diary.json')));
  site.status = 200;
  assert.equal(await mine.write(''), null);
  assert.deepEqual([mine.status().writes, mine.status().listenbrainz], [false, 'some one']);
  assert.ok(!existsSync(files.path('diary.json')) && !files.read('spotify.json').includes(TOKEN));
  await settle();
  calls.length = 0;
  await pass(300);
  assert.deepEqual(calls, []);
  await mine.write(TOKEN);
  await mine.diary('another');
  assert.equal(mine.status().writes, false, 'the token is not theirs');
  await mine.write(TOKEN);
  mine.off();
  assert.ok(!existsSync(files.path('spotify.json')));
  assert.equal(make().status().writes, false);
});
test('turned on in the middle of a song, it takes that song up', async (t) => {
  const { mine, computer, pass, plays, said } = desk(t);
  computer();
  await pass(20);
  await mine.write(TOKEN);
  await pass(110);
  assert.ok(said().includes('playing_now'));
  assert.deepEqual(plays(), [['Night Bus', 20]]);
});
test('without an answer the token is not kept', async (t) => {
  const { mine, site } = desk(t);
  site.status = 0;
  assert.match(await mine.write(TOKEN), /did not answer/);
  assert.equal(mine.status().writes, false);
});
test('the page turns it on through the app, and never sees the token', async (t) => {
  const files = new Files(mkdtempSync(join(tmpdir(), 'spindle-'))), player = new Player({ files, start: () => assert.fail('not started here') });
  const mine = account({ player, files, home: '', fetch: async (url) => Response.json(url.endsWith('validate-token') ? { valid: true, user_name: 'someone' } : { payload: { listens: [] } }) });
  const app = await serve({ player, files, port: 0, account: mine, share: { status: () => ({}) } });
  t.after(() => { app.close(); mine.stop(); });
  const post = (value) => fetch(`http://127.0.0.1:${app.port}/api/account`, { method: 'POST', body: JSON.stringify(value) });
  assert.equal((await post({ token: 'no' })).status, 400);
  const answer = await (await post({ token: TOKEN })).text();
  assert.match(answer, /"writes":true/);
  assert.ok(!answer.includes(TOKEN) && !(await (await fetch(`http://127.0.0.1:${app.port}/api/app`)).text()).includes(TOKEN));
  assert.equal((await (await post({ token: '' })).json()).writes, false);
});
