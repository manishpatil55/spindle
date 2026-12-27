// Invented songs, so the widgets can be tried without a player. The covers are ours.
import { asset } from './assets.js';
import { dataLink } from './picture.js';

const SONGS = {
  'night-bus': ['Night Bus', 'The Late Shift', 'Last Stop', 214],
  'salt-flats': ['Salt Flats', 'Marble Motel', 'Mirage Season', 252],
  tiger: ['Tiger in the Stairwell (Long Way Down Version)', 'Kettle & Crown', 'House Rules', 187],
  'slow-elevator': ['Slow Elevator', 'Office Plants', 'Mezzanine Music', 301],
};
const cover = (slug) => asset(`src/covers/${slug}.png`);

/**
 * A source like the real ones. The song is on repeat, so a demo is always part-way through.
 * A `steady` one is always at the same place, so its picture can be kept and shown again.
 */
export function demo(slug, state, clock, steady = false) {
  if (!Object.hasOwn(SONGS, slug)) slug = 'night-bus';
  const song = (key) => {
    const [title, artist, album, seconds] = SONGS[key];
    return { title, artist, album, art: dataLink(cover(key)), url: 'https://open.spotify.com/', duration: seconds * 1000, progress: 0, playedAt: null, app: 'spotify' };
  };
  const minutes = (count) => clock() - count * 60_000;
  return {
    async now() {
      if (state === 'off') return { state };
      const track = song(slug);
      if (state === 'last') return { ...track, state, playedAt: minutes(125) };
      return { ...track, state: state === 'paused' ? state : 'playing', progress: Math.floor(steady ? track.duration * 0.4 : (clock() + track.duration * 0.3) % track.duration) };
    },
    async recent(count) {
      const others = Object.keys(SONGS).filter((key) => key !== slug), times = [6, 14, 71, 190, 260];
      return [...others, ...others].slice(0, Math.min(count, 5)).map((key, i) => ({ ...song(key), playedAt: minutes(times[i]) }));
    },
    async top(count) { return Object.keys(SONGS).map(song).slice(0, count); },
    async cover(url) { return url ? Buffer.from(url.split(',')[1], 'base64') : null; },
  };
}
