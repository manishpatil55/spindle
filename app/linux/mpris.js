// Understands what Linux players say about themselves over D-Bus (the MPRIS standard), as told by
// `busctl` or `playerctl`. Nothing here runs a program: reader.js does.
import { fileURLToPath } from 'node:url';
import { isMusic } from '../music.js';

const PREFIX = 'org.mpris.MediaPlayer2.', PATH = '/org/mpris/MediaPlayer2', PROXY = 'playerctld';
const FIELDS = ['playerInstance', 'playerName', 'status', 'position', 'mpris:length', 'title', 'artist', 'album', 'mpris:artUrl'];
const [FIELD, RECORD] = ['\x1f', '\x1e']; // separators that no title has

const call = (name, path, ...what) => ['--user', '--json=short', 'call', name, path, ...what];
const state = (status) => ({ playing: 'playing', paused: 'paused' })[String(status).toLowerCase()] || 'off';
const text = (value) => (Array.isArray(value) ? value.filter(Boolean).join(', ') : value == null ? '' : String(value));
const ms = (micros) => Math.max(Math.round(Number(micros) / 1000), 0) || 0;
/** 'firefox.instance_1_84' is one of many windows of 'firefox'. */
const short = (name) => name.replace(/\.instance.*$/, '');
const tidy = (name) => short(name).replace(/^./, (letter) => letter.toUpperCase());

/** The arguments for `busctl`, and what its answers mean. */
export const busctl = {
  names: call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames'),
  about: (name) => call(PREFIX + name, PATH, 'org.freedesktop.DBus.Properties', 'GetAll', 's', 'org.mpris.MediaPlayer2.Player'),
  title: (name) => call(PREFIX + name, PATH, 'org.freedesktop.DBus.Properties', 'Get', 'ss', 'org.mpris.MediaPlayer2', 'Identity'),

  readNames: (said) => plain(JSON.parse(said))[0].filter((name) => name.startsWith(PREFIX)).map((name) => name.slice(PREFIX.length)).filter((name) => name !== PROXY),
  readTitle: (said) => text(plain(JSON.parse(said))[0]),
  readPlayer(name, said, title) {
    const { PlaybackStatus, Position, Metadata = {} } = plain(JSON.parse(said))[0];
    return {
      name, app: short(name), player: title || tidy(name), state: state(PlaybackStatus), title: text(Metadata['xesam:title']), artist: text(Metadata['xesam:artist']),
      album: text(Metadata['xesam:album']), art: text(Metadata['mpris:artUrl']), progress: ms(Position), duration: ms(Metadata['mpris:length']),
    };
  },
};

/** The same for `playerctl`, which tells everything at once. */
export const playerctl = {
  about: ['--all-players', 'metadata', '--format', FIELDS.map((field) => `{{${field}}}`).join(FIELD) + RECORD],

  readPlayers: (said) => said.split(RECORD).map((record) => record.replace(/^\n/, '').split(FIELD)).filter((fields) => fields.length === FIELDS.length)
    .map(([name, app, status, position, length, title, artist, album, art]) =>
      ({ name, app, player: tidy(app), state: state(status), title, artist, album, art, progress: ms(position), duration: ms(length) }))
    .filter(({ app }) => app !== PROXY),
};

/** busctl wraps every value as {type, data}. */
function plain(value) {
  if (Array.isArray(value)) return value.map(plain);
  if (!value || typeof value !== 'object') return value;
  if ('type' in value && 'data' in value) return plain(value.data);
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, plain(inner)]));
}

/** The music player to show: one that is playing, and Spotify if several are, else a paused one, and rather the one shown before. */
export function pick(players, before) {
  const rank = (p) => (p.state === 'playing' ? 4 + 2 * /spotify/i.test(p.app) : 0) + (p.name === before ? 1 : 0);
  return players.filter((p) => p.state !== 'off' && p.title && isMusic(p)).sort((a, b) => rank(b) - rank(a))[0] || null;
}

/** Where a cover is: {file} or {web}, or null for an address that is neither. */
export function whereIs(art) {
  try {
    const url = new URL(art);
    if (url.protocol === 'file:') return { file: fileURLToPath(url) };
    // Old versions of Spotify give an address that no longer answers.
    if (url.hostname === 'open.spotify.com') return { web: `https://i.scdn.co${url.pathname}` };
    return ['https:', 'data:'].includes(url.protocol) ? { web: url.href } : null;
  } catch { return null; }
}

/** Whether `after` is worth telling to someone who was told `before`; `at` is when each was seen. */
export function changed(before, after) {
  if (!before || !after) return before !== after;
  if (['state', 'title', 'artist', 'album', 'app', 'duration', 'cover'].some((key) => before[key] !== after[key])) return true;
  if (after.progress === before.progress) return false; // paused, or a player that does not know
  const passed = after.state === 'playing' ? after.at - before.at : 0;
  // Two seconds of slack, so that rounding does not look like a jump in the song.
  return Math.abs(after.progress - before.progress - passed) > 2000;
}

/** A player as a line of the contract. */
export const line = (moment) => JSON.stringify(moment ? {
  state: moment.state, title: moment.title, artist: moment.artist, album: moment.album, app: moment.app, player: moment.player,
  progress_ms: moment.progress, duration_ms: moment.duration, ...(moment.cover && { cover: moment.cover }),
} : { state: 'off' });
