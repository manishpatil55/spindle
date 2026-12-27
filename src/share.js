// Shared songs. The app on someone's computer sends what plays there, and anyone who knows the
// public id can see it. The id is made from the secret, so seeing never allows changing.
import { createHash, randomBytes } from 'node:crypto';
import { isJpeg, isPng, pixels } from './picture.js';
import { later } from './source.js';

const MINUTE = 60_000, HOUR = 60 * MINUTE, WEEK = 7 * 24 * 3600; // WEEK is in seconds, for the store
export const COVER_BYTES = 60 * 1024;
const BODY_BYTES = 120 * 1024;
const COVER_SIDE = 640; // pixels. Small files can hold enormous pictures, which are slow to read
const SONGS = 6;
const GAP = 2000; // between two changes
const SILENCE = 15 * MINUTE; // how long a song is believed to play without news
const PAUSE = 5000; // how late the next song may be before the last one counts as over
const LIMITS = { changes: 40, writes: 120, ids: 10 }; // a minute, a minute, a day
const STATES = ['playing', 'paused', 'last', 'off'];

const PROBLEMS = {
  no_storage: [501, 'This site keeps no shared songs. Add an Upstash Redis database to it in Vercel, under Storage, and redeploy.'],
  not_shared: [404, 'Nothing is shared under this id. Turn on sharing in the app, and check the id in the address.'],
  bad_request: [400, 'Send a JSON object, with Content-Type: application/json.'],
  bad_secret: [400, 'The secret must be at least 32 random letters, digits, - or _.'],
  bad_song: [400, 'A song needs a state (playing, paused, last or off), a title, text as text and numbers as numbers.'],
  bad_cover: [400, `The cover must be a JPEG or PNG in base64, at most ${COVER_BYTES / 1024} KB and ${COVER_SIDE} pixels wide and high.`],
  too_big: [413, `Send at most ${BODY_BYTES / 1024} KB.`],
  rate_limited: [429, 'Too many changes. This clears by itself.'],
  no_favourites: [404, 'Shared songs come without favourites.'],
};

/** Why something was refused. `wait` is in seconds, when trying later helps. */
export class Refusal extends Error {
  constructor(code, wait) {
    const [status, fix] = PROBLEMS[code];
    super(`${code}: ${fix}`);
    Object.assign(this, { code, status, fix, wait });
  }
}

export const newSecret = () => randomBytes(32).toString('base64url');

const digest = (text) => createHash('sha256').update(text).digest('base64url').slice(0, 22);

/** The public id that belongs to a secret. */
export function idOf(secret) {
  // The count of different characters stops "aaaa…" and the like. Random ones never come close.
  if (typeof secret !== 'string' || !/^[\w-]{32,200}$/.test(secret) || new Set(secret).size < 8) throw new Refusal('bad_secret');
  return digest(secret);
}

// --- What may be shared -------------------------------------------------------------------------

const HOSTS = new Set(`open.spotify.com music.apple.com itunes.apple.com podcasts.apple.com
  music.youtube.com www.youtube.com youtube.com m.youtube.com youtu.be soundcloud.com www.soundcloud.com m.soundcloud.com
  tidal.com www.tidal.com listen.tidal.com deezer.com www.deezer.com bandcamp.com www.bandcamp.com
  www.qobuz.com open.qobuz.com play.qobuz.com pandora.com www.pandora.com mixcloud.com www.mixcloud.com audiomack.com
  last.fm www.last.fm song.link album.link music.yandex.ru music.yandex.com music.163.com y.qq.com
  gaana.com www.jiosaavn.com music.amazon.com music.amazon.ca music.amazon.com.au music.amazon.com.br music.amazon.com.mx
  music.amazon.co.jp music.amazon.co.uk music.amazon.de music.amazon.es music.amazon.fr music.amazon.in music.amazon.it`.split(/\s+/));

/** A page about a song on a site made for that, or null. */
function page(value) {
  const url = typeof value === 'string' && value.length < 1000 && URL.canParse(value) ? new URL(value) : null;
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  if (url.pathname === '/redirect') return null; // YouTube's way out to anywhere
  return HOSTS.has(url.hostname) || /^[a-z0-9-]+\.bandcamp\.com$/.test(url.hostname) ? url.href : null;
}

function text(value, most = 300) {
  if (value == null) return '';
  if (typeof value !== 'string') throw new Refusal('bad_song');
  // Control characters would break the drawing, and the others can turn a line of text around.
  const clean = value.toWellFormed().replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069\ufffe\uffff]/gu, ' ').trim();
  return [...clean].slice(0, most).join('');
}

/** Players say odd things about live radio, so a number out of range counts as unknown. */
function number(value, low, high, unknown = null) {
  if (value == null) return unknown;
  if (typeof value !== 'number') throw new Refusal('bad_song');
  return value >= low && value <= high ? value : unknown;
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function song(given, time) {
  if (!isObject(given)) throw new Refusal('bad_song');
  const playedAt = number(given.playedAt, 0, time + 24 * HOUR); // a computer's clock may run ahead
  const title = text(given.title), duration = Math.round(number(given.duration, 0, 48 * HOUR, 0));
  if (!title) throw new Refusal('bad_song');
  return {
    title, artist: text(given.artist), album: text(given.album), art: null, url: page(given.url), duration,
    progress: Math.min(Math.round(number(given.progress, 0, 48 * HOUR, 0)), duration || Infinity),
    playedAt: playedAt && Math.min(playedAt, time), app: text(given.app, 40).toLowerCase(),
    tempo: number(given.tempo, 20, 400), energy: number(given.energy, 0, 1),
  };
}

function moment(given, time) {
  if (!isObject(given) || !STATES.includes(given.state)) throw new Refusal('bad_song');
  return given.state === 'off' ? { state: 'off' } : { state: given.state, ...song(given, time) };
}

/** Width and height as the file states them, without reading the whole picture. */
function side(file) {
  if (isPng(file)) return file.length > 24 ? Math.max(file.readUInt32BE(16), file.readUInt32BE(20)) : Infinity;
  for (let at = 2; at + 9 < file.length && file[at] === 0xff; at += 2 + file.readUInt16BE(at + 2)) {
    const mark = file[at + 1];
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return Math.max(file.readUInt16BE(at + 5), file.readUInt16BE(at + 7));
  }
  return Infinity;
}

const SCAN = Buffer.from('ffda', 'hex');

/** Whether these bytes may be sent as a cover: small, and truly a JPEG or PNG. */
export function coverFits(bytes) {
  if (!bytes?.length || bytes.length > COVER_BYTES || !(isJpeg(bytes) || isPng(bytes))) return false;
  const file = Buffer.from(bytes);
  let scans = 0;
  for (let at = file.indexOf(SCAN); at >= 0 && isJpeg(file); at = file.indexOf(SCAN, at + 2)) if (++scans > 20) return false; // real ones have about ten, and each takes time
  return side(file) <= COVER_SIDE && Boolean(pixels(file));
}

function readCover(given) {
  const longest = Math.ceil(COVER_BYTES / 3) * 4;
  if (typeof given !== 'string' || given.length > longest || !/^[A-Za-z0-9+/]+={0,2}$/.test(given)) throw new Refusal('bad_cover');
  const file = Buffer.from(given, 'base64');
  if (!coverFits(file)) throw new Refusal('bad_cover');
  return file.toString('base64');
}

function readBody(body) {
  const said = typeof body === 'string' ? body : JSON.stringify(body) ?? '';
  if (Buffer.byteLength(said) > BODY_BYTES) throw new Refusal('too_big');
  let data;
  try { data = JSON.parse(said); } catch { /* refused below */ }
  if (!isObject(data)) throw new Refusal('bad_request');
  return data;
}

/** One sender. A home gets a whole block of version 6 addresses, so its first half is what counts. */
function sender(address) {
  let name = String(address || 'unknown').split(',')[0].trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
  if (name.includes(':')) {
    const [head, tail] = name.split('::').map((half) => half.split(':').filter(Boolean));
    name = (tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head).slice(0, 4).map((part) => part.replace(/^0+(?=.)/, '')).join(':');
  }
  return digest(name);
}

// --- Keeping and finding ------------------------------------------------------------------------

/** What a kept moment has become by now. */
function aged({ now, at }, time) {
  if (now.state !== 'playing') return now;
  const age = Math.max(0, time - at), left = now.duration ? now.duration - now.progress : Infinity;
  if (age <= left + PAUSE && age <= SILENCE) return later(now, age);
  return { ...now, state: 'last', progress: 0, playedAt: at + Math.min(left, age, SILENCE) };
}

/** store: see src/store.js, or null when this site has none. */
export function relay({ store, clock = Date.now }) {
  const covers = new Map(); // lately shown ones, so that most views read only a few hundred bytes

  /** Takes a message from an app: an object, or the JSON of one. */
  async function put(body, address) {
    if (!store) throw new Refusal('no_storage');
    const said = readBody(body), id = idOf(said.secret), time = clock();
    if (said.off === true) return drop(id);

    const now = moment(said.now, time);
    if (said.recent != null && !Array.isArray(said.recent)) throw new Refusal('bad_song');
    const recent = (said.recent ?? []).slice(0, SONGS).map((given) => song(given, time));

    const from = sender(address);
    const [writes, changes, text, returning] = await store.run(['count', `writes:${from}`, 60], ['count', `changes:${id}`, 60], ['get', `now:${id}`], ['get', `was:${id}`]);
    if (writes > LIMITS.writes || changes > LIMITS.changes) throw new Refusal('rate_limited', 60 - (Math.floor(time / 1000) % 60));
    const before = text && JSON.parse(text);
    if (before && time - before.at < GAP) throw new Refusal('rate_limited', 2);
    if (!before && !returning) {
      const [ids] = await store.run(['count', `ids:${from}`, 24 * 3600]);
      if (ids > LIMITS.ids) throw new Refusal('rate_limited', 3600);
    }

    const cover = now.state !== 'off' && said.cover != null ? readCover(said.cover) : null;
    const same = before && before.now.title === now.title && before.now.artist === now.artist;
    const art = cover ? digest(cover) : same ? before.art : null;
    const [, kept] = await store.run(
      ['set', `now:${id}`, JSON.stringify({ at: time, now, recent, art }), WEEK],
      cover ? ['set', `cover:${id}`, cover, WEEK] : art ? ['keep', `cover:${id}`, WEEK] : ['drop', `cover:${id}`],
    );
    return { id, cover: Boolean(art && kept) }; // whether there is a cover, so the app knows when to send it again
  }

  async function drop(id) {
    covers.delete(id);
    const [gone] = await store.run(['drop', `now:${id}`], ['drop', `cover:${id}`]);
    // Switching off and on again is not a new id. This remembers the id for a day, and no song.
    if (gone) await store.run(['set', `was:${id}`, '1', 24 * 3600]);
    return { id };
  }

  async function read(id) {
    if (!store) throw new Refusal('no_storage');
    const text = /^[\w-]{22}$/.test(id) ? (await store.run(['get', `now:${id}`]))[0] : null;
    if (!text) throw new Refusal('not_shared');
    return JSON.parse(text);
  }

  async function readKeptCover(id, art) {
    if (!art) return null;
    if (covers.get(id)?.art !== art) {
      const [text] = await store.run(['get', `cover:${id}`]);
      if (!text || digest(text) !== art) return null;
      if (covers.size > 50) covers.clear();
      covers.set(id, { art, file: Buffer.from(text, 'base64') });
    }
    return covers.get(id).file;
  }

  /** The source for a public id. Nothing is looked up until it is asked something. */
  function find(id, origin = '') {
    let asked;
    const kept = () => (asked ??= read(id));
    const now = async () => {
      const found = await kept(), current = aged(found, clock());
      return found.art && current.state !== 'off' ? { ...current, art: `${origin}/api/spotify?format=cover&from=${id}&v=${found.art}` } : current;
    };
    return {
      now,
      async recent(count) {
        const { recent } = await kept(), last = await now();
        const missing = last.state === 'last' && (recent[0]?.title !== last.title || recent[0]?.artist !== last.artist);
        return (missing ? [last, ...recent] : recent).slice(0, count);
      },
      // The site answers this code with the recent songs, under their own heading.
      async top() { throw Object.assign(new Refusal('no_favourites'), { code: 'missing_permission' }); },
      async cover(art) { return art ? readKeptCover(id, (await kept()).art) : null; },
    };
  }

  /** The bytes of one cover, as named in `art`. */
  async function cover(id, art) {
    const kept = await read(id), file = kept.art === art ? await readKeptCover(id, art) : null;
    if (!file) throw new Refusal('not_shared');
    return file;
  }

  return { put, find, cover };
}

// --- Over HTTP ----------------------------------------------------------------------------------

const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" };

function refused(error, log) {
  const known = Boolean(error.code && error.fix && error.status);
  if (!known || error.status === 503) log(known ? `spindle: ${error.message}` : `spindle: ${error.name} while sharing`);
  return Response.json(known ? { error: error.code, fix: error.fix } : { error: 'unexpected', fix: 'See the function logs.' }, {
    status: known ? error.status : 500, headers: { ...SAFE, 'Cache-Control': 'no-store', ...(error.wait && { 'Retry-After': String(error.wait) }) },
  });
}

async function readAll(request) {
  if (Number(request.headers.get('Content-Length')) > BODY_BYTES) throw new Refusal('too_big');
  const parts = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    if ((size += part.length) > BODY_BYTES) throw new Refusal('too_big');
    parts.push(part);
  }
  return Buffer.concat(parts).toString();
}

/** Answers POST and DELETE from apps. Asking for JSON keeps other websites out: browsers then ask first, and get no. */
export function inbox(relay, { log = console.error } = {}) {
  return async (request) => {
    try {
      if (!['POST', 'DELETE'].includes(request.method)) return new Response(null, { status: 405, headers: { ...SAFE, Allow: 'POST, DELETE' } });
      if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) throw new Refusal('bad_request');
      const body = readBody(await readAll(request));
      if (request.method === 'DELETE') body.off = true;
      const address = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for');
      return Response.json(await relay.put(body, address), { headers: { ...SAFE, 'Cache-Control': 'no-store' } });
    } catch (error) {
      return refused(error, log);
    }
  };
}

/** Answers /api/spotify?format=cover&from=…&v=…, which is where `art` points. */
export async function showCover(relay, request, { log = console.error } = {}) {
  const ask = new URL(request.url).searchParams;
  try {
    const file = await relay.cover(ask.get('from') ?? '', ask.get('v'));
    // Kept by the browser that saw it, never by the site, so that switching off is final.
    return new Response(file, { headers: { ...SAFE, 'Content-Type': isPng(file) ? 'image/png' : 'image/jpeg', 'Cache-Control': 'private, max-age=3600', 'Access-Control-Allow-Origin': '*' } });
  } catch (error) {
    return refused(error, log);
  }
}
