import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'node:test';
import { Files } from '../app/files.js';
import { appName, Player } from '../app/player.js';
import { COVER, fakeClock } from './fake-spotify.js';

const JPEG = COVER.toString('base64'); // any picture will do
const song = (over = {}) => ({ state: 'playing', title: 'Night Bus', artist: 'The Late Shift', album: 'Last Stop', app: 'com.spotify.client', player: 'Spotify', progress_ms: 10_000, duration_ms: 200_000, cover: JPEG, ...over });

function open(files = new Files(mkdtempSync(join(tmpdir(), 'spindle-')))) {
  const clock = fakeClock(), children = [], changes = [];
  const player = new Player({ clock, files, wait: 1, start: () => {
    const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stdin: new PassThrough(), kill() { this.killed = true; } });
    children.push(child);
    return child;
  } });
  player.on((kind, value) => changes.push([kind, value]));
  player.open();
  const say = (value) => player.take(typeof value === 'string' ? value : JSON.stringify(value));
  return { player, clock, children, changes, files, say };
}

test('follows what the reader says', async () => {
  const { player, clock, say, changes } = open();
  assert.deepEqual(await player.now(), { state: 'off' });
  say(song());
  clock.tick(5);
  const now = await player.now();
  assert.deepEqual([now.state, now.title, now.progress, now.duration, now.app], ['playing', 'Night Bus', 15_000, 200_000, 'spotify']);
  assert.deepEqual(Buffer.from(await player.cover(now.art)), COVER);
  assert.match(now.art, /^\/api\/cover\/[0-9a-f]+$/);
  assert.equal(changes.filter(([kind]) => kind === 'now').length, 1);
});
test('a line may arrive in pieces, and nonsense is ignored', async () => {
  const { player, children } = open(), line = `${JSON.stringify(song({ title: 'Ночь 🎧' }))}\n`, bytes = Buffer.from(line);
  for (let i = 0; i < bytes.length; i += 1000) children[0].stdout.write(bytes.subarray(i, i + 1000));
  children[0].stdout.write('perl: warning\n{"state":"dancing"}\n[]\nnull\n{"state":"playing","title":7}\n');
  await new Promise((done) => setTimeout(done, 20));
  assert.equal((await player.now()).title, 'Ночь 🎧');
});
test('remembers songs that were really listened to', async () => {
  const { player, clock, say } = open();
  say(song());
  clock.tick(100);
  say(song({ title: 'Skipped' }));
  clock.tick(3);
  say(song({ title: 'Third' }));
  assert.deepEqual((await player.recent(5)).map((p) => p.title), ['Night Bus']);
  clock.tick(90);
  say({ state: 'off' });
  const now = await player.now();
  assert.deepEqual([now.state, now.title, now.playedAt], ['last', 'Third', clock()]);
  assert.ok(await player.cover(now.art));
});
test('the same song on repeat is one entry in recent and two in top', async () => {
  const { player, clock, say } = open();
  for (const title of ['A', 'B', 'B', 'C']) { say(song({ title, progress_ms: 0 })); clock.tick(199); say(song({ title, progress_ms: 199_000 })); clock.tick(1); say({ state: 'off' }); }
  assert.deepEqual((await player.recent(5)).map((p) => p.title), ['C', 'B', 'A']);
  assert.equal((await player.top(1))[0].title, 'B');
});
test('history survives a restart', async () => {
  const { say, clock, files } = open();
  say(song());
  clock.tick(100);
  say({ state: 'off' });
  const { player } = open(new Files(files.folder)), now = await player.now();
  assert.deepEqual([now.state, now.title], ['last', 'Night Bus']);
  assert.ok(await player.cover(now.art));
});
test('songs are kept for a month', async () => {
  const { say, clock, files } = open();
  say(song());
  clock.tick(100);
  say({ state: 'off' });
  assert.equal(files.load('history.json').length, 1);
  const later = new Player({ files, clock: () => clock() + 31 * 86_400_000, start: () => {} });
  assert.deepEqual([await later.recent(5), files.load('history.json')], [[], []]);
});
test('starts the reader again when it dies, until closed', async () => {
  const { player, children } = open();
  children[0].emit('exit', 1);
  await new Promise((done) => setTimeout(done, 20));
  assert.equal(children.length, 2);
  player.close();
  children[1].emit('exit', 0);
  await new Promise((done) => setTimeout(done, 20));
  assert.equal(children.length, 2);
  assert.ok(children[1].killed);
});
test('hears the music, and starts over with each song', async () => {
  const { player, clock, say, changes } = open();
  say(song());
  for (let i = 0; i < 300; i++) { const kick = i % 15 ? 0.1 : 0.9; say({ bands: Array(16).fill(kick) }); clock.time += 1000 / 30; }
  assert.ok(Math.abs((await player.now()).tempo - 120) <= 2, `${(await player.now()).tempo}`);
  assert.equal(changes.filter(([kind]) => kind === 'sound').length, 300);
  say(song({ title: 'Next' }));
  assert.equal((await player.now()).tempo, null);
});
test('knows apps by plain names', () => {
  const names = { 'com.spotify.client': 'spotify', 'Spotify.exe': 'spotify', 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify': 'spotify', 'com.apple.Music': 'music', 'com.brave.Browser': 'brave', 'com.google.Chrome': 'chrome', 'Microsoft.ZuneMusic_8wekyb3d8bbwe!Microsoft.ZuneMusic': 'media player', 'org.videolan.vlc': 'vlc', 'com.example.Tunes': 'tunes', '': 'player' };
  for (const [id, name] of Object.entries(names)) assert.equal(appName(id), name, id);
  assert.equal(appName('308046B0AF4A39CB', 'Firefox'), 'firefox');
  assert.equal(appName('Acme.Tunes_8wekyb3d8bbwe!App', 'Acme Tunes'), 'acme tunes');
});
test('says why it cannot see the players', async () => {
  const { player, say } = open();
  say({ state: 'off', error: 'No media controls here' });
  assert.equal(player.problem, 'No media controls here');
  say(song());
  assert.equal(player.problem, '');
});
test('takes control characters out of what players say', async () => {
  const { player } = open();
  player.take(JSON.stringify({ state: 'playing', title: 'Night\u001b]52;c;eA==\u0007Bus', artist: 'A\nB', app: 'spotify' }));
  const { title, artist } = await player.now();
  assert.deepEqual([title, artist], ['Night ]52;c;eA== Bus', 'A B']);
});

const video = (over = {}) => song({ title: 'How to fix a tap', artist: 'Channel', album: '', app: 'com.brave.Browser', player: 'Brave Browser', ...over });
test('a video is as good as nothing: the last song stays, and the list holds only songs', async () => {
  const { player, clock, say } = open();
  say(video());
  clock.tick(600);
  assert.deepEqual(await player.now(), { state: 'off' });
  say(song());
  clock.tick(60);
  say(video());
  clock.tick(600);
  const now = await player.now();
  assert.deepEqual([now.state, now.title], ['last', 'Night Bus']);
  say({ state: 'off' });
  assert.deepEqual((await player.recent(9)).map((play) => play.title), ['Night Bus']);
  assert.deepEqual((await player.top(9)).map((play) => play.title), ['Night Bus']);
});
test('a video does not hide the song that plays on the phone', async () => {
  const { player, say } = open();
  player.report('account', { state: 'paused', title: 'Tiger', artist: 'Kites', app: 'spotify' });
  say(video());
  assert.deepEqual([(await player.now()).state, (await player.now()).title], ['paused', 'Tiger']);
});
test('videos that an older version remembered are forgotten', async () => {
  const files = new Files(mkdtempSync(join(tmpdir(), 'spindle-'))), playedAt = fakeClock()() - 1000;
  const play = (over) => ({ title: 'Night Bus', artist: 'The Late Shift', album: '', app: 'spotify', playedAt, ...over });
  files.save('history.json', [play({ title: 'A video', app: 'brave' }), play(), play({ title: 'On the phone', app: 'player', from: 'account' })]);
  const { player } = open(files);
  assert.deepEqual((await player.recent(9)).map(({ title }) => title), ['Night Bus', 'On the phone']);
  assert.equal(files.load('history.json').length, 2);
});
test('moves only to the sound of a song, not of a video or while paused', () => {
  const { say, changes } = open(), bands = Array(16).fill(0.5), sounds = () => changes.filter(([kind]) => kind === 'sound').length;
  say(video());
  say({ bands });
  assert.equal(sounds(), 0);
  say(song({ state: 'paused' }));
  say({ bands });
  assert.equal(sounds(), 0);
  say(song());
  say({ bands });
  assert.equal(sounds(), 1);
});
