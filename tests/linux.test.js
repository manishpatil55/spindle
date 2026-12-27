import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { busctl, changed, line, pick, playerctl, whereIs } from '../app/linux/mpris.js';

const NAMES = JSON.stringify({ type: 'as', data: [[':1.5', 'org.mpris.MediaPlayer2.playerctld', 'org.mpris.MediaPlayer2.spotify', 'org.freedesktop.Notifications', 'org.mpris.MediaPlayer2.firefox.instance_1_84']] });
const about = (over = {}, art = 'https://i.scdn.co/image/abc') => JSON.stringify({ type: 'a{sv}', data: [{
  PlaybackStatus: { type: 's', data: 'Playing' }, Rate: { type: 'd', data: 1 }, Position: { type: 'x', data: 61_500_000 },
  Metadata: { type: 'a{sv}', data: {
    'mpris:trackid': { type: 'o', data: '/com/spotify/track/1' }, 'mpris:length': { type: 't', data: 200_000_000 }, 'mpris:artUrl': { type: 's', data: art },
    'xesam:album': { type: 's', data: 'Late' }, 'xesam:artist': { type: 'as', data: ['Ada', 'Bo'] }, 'xesam:title': { type: 's', data: 'Night "Bus" $(id)' },
  } }, ...over,
}] });
const player = (over = {}) => ({ name: 'spotify', app: 'spotify', player: 'Spotify', state: 'playing', title: 'A', artist: 'B', album: 'C', progress: 1000, duration: 9000, at: 0, ...over });

test('reads players from busctl', () => {
  assert.deepEqual(busctl.readNames(NAMES), ['spotify', 'firefox.instance_1_84']);
  assert.equal(busctl.readTitle('{"type":"v","data":[{"type":"s","data":"Mozilla Firefox"}]}'), 'Mozilla Firefox');
  assert.deepEqual(busctl.readPlayer('spotify', about(), 'Spotify'), {
    name: 'spotify', app: 'spotify', player: 'Spotify', state: 'playing', title: 'Night "Bus" $(id)', artist: 'Ada, Bo', album: 'Late',
    art: 'https://i.scdn.co/image/abc', progress: 61_500, duration: 200_000,
  });
});
test('a player with nothing to say is off', () => {
  const said = busctl.readPlayer('firefox.instance_1_84', '{"type":"a{sv}","data":[{"PlaybackStatus":{"type":"s","data":"Stopped"}}]}');
  assert.deepEqual(said, { name: 'firefox.instance_1_84', app: 'firefox', player: 'Firefox', state: 'off', title: '', artist: '', album: '', art: '', progress: 0, duration: 0 });
  assert.equal(pick([said]), null);
});

test('reads players from playerctl', () => {
  const record = (...fields) => `${fields.join('\x1f')}\x1e\n`;
  const said = record('vlc', 'vlc', 'Paused', '5000000', '', 'Two\nlines', 'Ada', '', 'file:///tmp/a.jpg') + record('firefox.instance_1_84', 'firefox', 'Playing', '', '1000000', 'Clip', '', '', '');
  const players = playerctl.readPlayers(said);
  assert.deepEqual(players[0], { name: 'vlc', app: 'vlc', player: 'Vlc', state: 'paused', title: 'Two\nlines', artist: 'Ada', album: '', art: 'file:///tmp/a.jpg', progress: 5000, duration: 0 });
  assert.equal(pick(players), null); // a clip, and a file without an album
  assert.deepEqual(playerctl.readPlayers(''), []);
});

test('prefers what is playing, then what was shown before', () => {
  const [spotify, vlc] = [player(), player({ name: 'vlc', app: 'vlc' })];
  assert.equal(pick([{ ...spotify, state: 'paused' }, vlc], 'spotify').name, 'vlc');
  assert.equal(pick([vlc, player({ name: 'tidal', app: 'tidal' })], 'tidal').name, 'tidal');
  assert.equal(pick([vlc, spotify], 'vlc').name, 'spotify'); // both play
  assert.equal(pick([{ ...spotify, state: 'paused' }, { ...vlc, state: 'paused' }], 'vlc').name, 'vlc');
  assert.equal(pick([{ ...spotify, title: '' }]), null);
  assert.equal(pick([{ ...spotify, state: 'paused' }, player({ name: 'firefox', app: 'firefox', album: '' })]).name, 'spotify'); // a video plays
});

test('speaks up only when something changed', () => {
  assert.equal(changed(player(), player({ progress: 4000, at: 3100 })), false);
  assert.equal(changed(player(), player({ progress: 8000, at: 3100 })), true); // moved ahead
  assert.equal(changed(player(), player({ progress: 1000, at: 60_000 })), false); // a player that never says where it is
  assert.equal(changed(player(), player({ title: 'Z' })), true);
  assert.equal(changed(player(), player({ cover: 'x' })), true);
  assert.equal(changed(null, null), false);
  assert.equal(changed(player(), null), true);
});

test('covers come from files and the web, not from elsewhere', () => {
  if (process.platform !== 'win32') assert.deepEqual(whereIs('file:///tmp/a%20b.png'), { file: '/tmp/a b.png' });
  assert.deepEqual(whereIs('https://open.spotify.com/image/abc'), { web: 'https://i.scdn.co/image/abc' });
  assert.equal(whereIs('http://192.168.0.1/admin'), null);
  assert.equal(whereIs(''), null);
});

test('lines follow the contract', () => {
  assert.deepEqual(JSON.parse(line(null)), { state: 'off' });
  assert.deepEqual(Object.keys(JSON.parse(line(player({ cover: 'x' })))), ['state', 'title', 'artist', 'album', 'app', 'player', 'progress_ms', 'duration_ms', 'cover']);
});

test('the reader asks busctl, tells the player nothing, and stops when its input closes', { skip: process.platform === 'win32' }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'spindle-'));
  try {
    const cover = join(folder, 'cover.png'), png = Buffer.from('89504e470d0a1a0a00', 'hex');
    writeFileSync(cover, png);
    for (const [name, words] of Object.entries({ names: NAMES, spotify: about({}, pathToFileURL(cover).href), title: '{"type":"v","data":[{"type":"s","data":"Spotify"}]}' })) writeFileSync(join(folder, name), words);
    writeFileSync(join(folder, 'busctl'), `#!/bin/sh
cd '${folder}'
case "$*" in
  *ListNames*) cat names ;;
  *spotify*GetAll*) cat spotify ;;
  *Identity*) cat title ;;
  *PlayPause*|*Next*|*Previous*) echo "$*" > asked ;;
  *) exit 1 ;;
esac
`);
    chmodSync(join(folder, 'busctl'), 0o755);
    const child = spawn(process.execPath, [fileURLToPath(new URL('../app/linux/reader.js', import.meta.url))], { env: { ...process.env, PATH: `${folder}:${process.env.PATH}` }, stdio: ['pipe', 'pipe', 'inherit'] });
    const over = new Promise((resolve) => child.on('exit', resolve)), said = [];
    for await (const words of createInterface({ input: child.stdout })) {
      said.push(JSON.parse(words));
      if (said.at(-1).cover) break;
    }
    assert.equal(said[0].title, 'Night "Bus" $(id)');
    assert.equal(said.at(-1).cover, png.toString('base64'));
    child.stdin.write('next\n');
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(existsSync(join(folder, 'asked')), false);
    child.stdin.end();
    assert.equal(await over, 0);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
