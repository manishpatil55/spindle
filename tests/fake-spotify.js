// A pretend Spotify behind fetch(), so the tests run the real client offline.
import { readFileSync } from 'node:fs';

export const COVER = readFileSync(new URL('../src/covers/night-bus.png', import.meta.url));

export const track = (over = {}) => ({
  type: 'track', name: 'Night Bus', duration_ms: 200000, artists: [{ name: 'The Late Shift' }],
  album: { name: 'Last Stop', images: [640, 300, 64].map((width) => ({ url: `https://i.scdn.co/image/${width}`, width })) },
  external_urls: { spotify: 'https://open.spotify.com/track/abc123' }, ...over,
});
export const playing = (item, progress_ms = 50000, is_playing = true) => ({ is_playing, progress_ms, item });
export const history = (...tracks) => ({ items: tracks.map((t) => ({ track: t, played_at: '2026-12-25T10:00:00.000Z' })) });

export function fakeSpotify() {
  const fake = {
    token: [200, { access_token: 'token-1', expires_in: 3600 }], now: [204], recent: [200, history(track({ name: 'Earlier Song' }))],
    top: [200, { items: [track({ name: 'Favourite' })] }], art: [200, COVER], down: false, calls: [], headers: {},
    count: (part) => fake.calls.filter((url) => url.includes(part)).length,
    async fetch(url, options = {}) {
      fake.calls.push(url);
      if (!options.signal) throw new Error(`no time limit set for ${url}`);
      if (fake.down) throw new TypeError('fetch failed');
      const path = new URL(url).pathname;
      const key = path === '/api/token' ? 'token' : path.endsWith('currently-playing') ? 'now' : path.endsWith('recently-played') ? 'recent' : path.endsWith('top/tracks') ? 'top' : 'art';
      const [status, body] = typeof fake[key] === 'function' ? fake[key]() : fake[key];
      return new Response(body === undefined ? null : body instanceof Uint8Array ? body : JSON.stringify(body), { status, headers: fake.headers });
    },
  };
  return fake;
}

export function fakeClock(start = 1_800_000_000_000) {
  const clock = () => clock.time;
  clock.time = start;
  clock.tick = (seconds) => (clock.time += seconds * 1000);
  return clock;
}
