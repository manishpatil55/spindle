// Which song is shown when more than one player has one.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Files } from '../app/files.js';
import { alike, Player } from '../app/player.js';
import { fakeClock } from './fake-spotify.js';

function open(files = new Files(mkdtempSync(join(tmpdir(), 'spindle-'))), clock = fakeClock()) {
  const player = new Player({ files, clock, start: () => assert.fail('not started here') });
  const here = (title, over = {}) => player.report('computer', title ? { state: 'playing', title, artist: 'One', album: 'Album', app: 'com.apple.Music', player: 'Music', progress_ms: 0, duration_ms: 200_000, ...over } : { state: 'off' });
  // ListenBrainz: late, and without a position. It never says that a song is paused.
  const phone = (title, over = {}) => player.report('account', title ? { state: 'playing', title, artist: 'Two', album: 'Album', app: 'spotify', player: 'Spotify', late: true, ...over } : { state: 'off' });
  const shows = async () => { const { state, title } = await player.now(); return title ? `${state} ${title}` : state; };
  return { player, clock, files, here, phone, shows };
}
const SPOTIFY = { app: 'com.spotify.client', player: 'Spotify' }, PAUSED = { state: 'paused' };

test('the same song under two spellings of its artists', () => {
  const song = (title, artist) => ({ title, artist });
  assert.ok(alike(song('Royalty', 'Egzod'), song('Royalty', 'Egzod, Maestro Chives, Neoni')));
  assert.ok(alike(song('royalty ', 'Egzod & Neoni'), song('Royalty', 'egzod')));
  assert.ok(!alike(song('Royalty', 'Egzod'), song('Royalty', 'Conor Maynard')) && !alike(song('Royalty', 'Egzod'), song('Mortals', 'Egzod')) && !alike(null, song('A', 'B')));
});
test('one is paused and the other plays: the one that plays is shown, both ways', async () => {
  const { here, phone, clock, shows } = open();
  here('Apple'); clock.tick(60); here('Apple', PAUSED); clock.tick(5);
  phone('Spotify');
  assert.equal(await shows(), 'playing Spotify');
  clock.tick(100); phone(null); clock.tick(5);
  here('Apple');
  assert.equal(await shows(), 'playing Apple');
});
test('both play: Spotify is shown', async () => {
  const { here, phone, clock, shows } = open();
  here('Apple'); clock.tick(60);
  phone('Spotify');
  assert.equal(await shows(), 'playing Spotify');
  here('Next Apple');
  assert.equal(await shows(), 'playing Spotify');
  phone(null);
  assert.equal(await shows(), 'playing Next Apple');
});
test('a song paused on the phone, which ListenBrainz does not notice, does not cover what begins here', async () => {
  const { here, phone, clock, shows } = open();
  phone('Spotify'); clock.tick(60);
  here('Apple');
  assert.equal(await shows(), 'playing Apple');
  clock.tick(30); phone('Next Spotify');
  assert.equal(await shows(), 'playing Next Spotify', 'a new song proves that it plays');
});
test('Spotify on this computer is believed before ListenBrainz, which is late', async () => {
  const { here, phone, clock, shows } = open();
  here('First', SPOTIFY); clock.tick(100);
  phone('First', { artist: 'One, Two' });
  assert.equal(await shows(), 'playing First');
  here('Second', SPOTIFY); clock.tick(30);
  assert.equal(await shows(), 'playing Second');
  here('Second', { ...SPOTIFY, ...PAUSED });
  assert.equal(await shows(), 'paused Second');
  phone('Second', { artist: 'One, Two' }); clock.tick(5);
  assert.equal(await shows(), 'paused Second', 'it still says that it plays');
  here(null);
  assert.equal(await shows(), 'last Second');
  phone('On the phone');
  assert.equal(await shows(), 'playing On the phone');
});
test('nothing plays: the song heard last is shown, not an older one that is still paused', async () => {
  const { here, phone, clock, shows, player } = open();
  here('Apple'); clock.tick(60); here('Apple', PAUSED); clock.tick(600);
  phone('Spotify'); clock.tick(100); phone(null);
  assert.equal(await shows(), 'last Spotify');
  assert.deepEqual((await player.recent(9)).map(({ title }) => title), ['Spotify', 'Apple']);
  here('Apple'); clock.tick(5); here('Apple', PAUSED);
  assert.equal(await shows(), 'paused Apple');
});
test('a song that ListenBrainz tells of afterwards also replaces an older paused one', async () => {
  const { here, player, clock, shows } = open(), last = (title, ago) => player.earlier({ title, artist: 'Two', album: '', app: 'spotify', playedAt: clock() - ago * 1000 });
  here('Apple'); clock.tick(60); here('Apple', PAUSED); clock.tick(600);
  last('Before', 700);
  assert.equal(await shows(), 'paused Apple');
  last('After', 100);
  assert.equal(await shows(), 'last After');
  here('Next Apple');
  assert.deepEqual((await player.recent(9)).map(({ title }) => title), ['After', 'Apple', 'Before'], 'in the order they were heard');
});
test('after a restart an old paused song does not come back over a newer one', async () => {
  const { files, clock, here, player } = open();
  here('Apple'); clock.tick(60); here('Apple', PAUSED);
  player.close();
  const later = open(files, clock);
  later.here('Apple', PAUSED);
  assert.equal(await later.shows(), 'paused Apple');
  clock.tick(600);
  later.player.earlier({ title: 'Spotify', artist: 'Two', album: '', app: 'spotify', playedAt: clock() - 60_000 });
  assert.equal(await later.shows(), 'last Spotify');
});
test('a paused song is shown when nothing else was ever heard', async () => {
  const { here, shows } = open();
  here('Apple', PAUSED);
  assert.equal(await shows(), 'paused Apple');
});
test('says whether another device is what plays, so that this one does not speak over it', () => {
  const { here, phone, clock, player } = open();
  here('Apple'); clock.tick(60);
  assert.equal(player.elsewhere, false);
  phone('Spotify');
  assert.equal(player.elsewhere, true);
  phone(null);
  assert.equal(player.elsewhere, false);
});
