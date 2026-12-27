import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isMusic, mayShare } from '../app/music.js';

const PLAYERS = ['spotify', 'com.spotify.client', 'Spotify.exe', 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify', 'com.apple.Music', 'music', 'org.gnome.Music', 'com.tidal.desktop', 'AppleInc.AppleMusicWin_nzyj5cx40ttqa!App'];
const BROWSERS = ['com.brave.Browser', 'brave', 'com.google.Chrome', 'com.apple.Safari', 'com.apple.WebKit.GPU', 'firefox.instance_1_23', 'MSEdge', 'company.thebrowser.Browser', '308046B0AF4A39CB'];

test('whatever a music player plays is music', () => {
  for (const app of PLAYERS) for (const album of ['', 'Last Stop', undefined]) assert.ok(isMusic({ app, album }), app);
});
test('a video names no album, so it is not music, in any browser or app', () => {
  for (const app of [...BROWSERS, 'org.videolan.vlc', 'com.apple.QuickTimePlayerX', 'us.zoom.xos', 'www.youtube.com-5E9B1A2C_pwa!App', 'spotifake', '', undefined, null]) {
    for (const album of ['', '  ', undefined, null, 7]) assert.ok(!isMusic({ app, album }), String(app));
  }
  assert.ok(!isMusic(null) && !isMusic({}));
});
test('a song that names its album is music in a browser, and in a player nobody here has heard of', () => {
  for (const app of [...BROWSERS, 'com.acme.tunes', 'org.videolan.vlc']) assert.ok(isMusic({ app, album: 'Last Stop' }), app);
});
test('podcasts, audiobooks and films are not music, even if they name something like an album', () => {
  for (const app of ['com.apple.podcasts', 'com.apple.TV', 'com.apple.iBooksX', 'com.netflix.app', 'com.audible.mac', 'fm.overcast.overcast']) assert.ok(!isMusic({ app, album: 'Season 1' }), app);
});
test('only music from a known player or a browser may be shared', () => {
  for (const app of PLAYERS) assert.ok(mayShare({ app, album: '' }), app);
  for (const app of BROWSERS) assert.ok(mayShare({ app, album: 'Last Stop' }) && !mayShare({ app, album: '' }), app);
  for (const app of ['com.acme.tunes', 'org.videolan.vlc', 'com.apple.podcasts', '', null]) assert.ok(!mayShare({ app, album: 'Last Stop' }), String(app));
});
