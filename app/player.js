// Follows the music this computer plays, and remembers what it played.
import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Ears } from '../src/ears.js';
import { isJpeg, isPng } from '../src/picture.js';
import { later } from '../src/source.js';
import { isMusic } from './music.js';

const LISTENED = 25_000; // a song played for less than this was skipped
const KEPT = 500, MONTH = 30 * 86_400_000, COVERS = 24;
const NAMES = [
  [/spotify/i, 'spotify'], [/apple\.music|itunes|applemusic/i, 'music'], [/tidal/i, 'tidal'], [/deezer/i, 'deezer'], [/youtube.*music|ytmusic|ytmdesktop/i, 'youtube music'],
  [/zunemusic/i, 'media player'], [/chrome/i, 'chrome'], [/brave/i, 'brave'], [/msedge|edgemac/i, 'edge'], [/firefox/i, 'firefox'], [/safari/i, 'safari'], [/vlc/i, 'vlc'],
];

/** 'com.apple.Music' and 'Spotify.exe' become 'music' and 'spotify'. `player` is the name people see. */
export function appName(id = '', player = '') {
  const known = NAMES.find(([like]) => like.test(id)) || NAMES.find(([like]) => like.test(player));
  if (known) return known[1];
  const last = id.replace(/\.exe$/i, '').split(/[.!\\/]/).pop().toLowerCase();
  return (last === 'app' ? player.toLowerCase() : last) || 'player';
}

const words = (value) => (typeof value === 'string' ? value.replace(/\p{Cc}+/gu, ' ').slice(0, 500) : ''); // a terminal would obey control characters
const time = (value) => (Number.isFinite(value) && value > 0 ? value : 0);
const same = (one, other) => one && other && one.title === other.title && one.artist === other.artist;

/** A source, like the Spotify one. `start` launches a reader: see docs/how-it-works.md. */
export class Player {
  #start; #clock; #files; #wait; #child; #closed = false; #listeners = new Set();
  #song = null; #at = 0; #heard = 0; // the current song, when it was reported, and how long it has played
  #said = { computer: null, account: null }; #lead = 'account'; // the last word of each, and which one is shown
  #from; // which of them said the current song
  #plays; #covers = new Map(); #ears = new Ears();

  constructor({ start, files, clock = Date.now, wait = 2000 }) {
    [this.#start, this.#files, this.#clock, this.#wait] = [start, files, clock, wait];
    const kept = files.load('history.json', []);
    this.#plays = kept.filter((p) => p?.title && p.playedAt && (p.from === 'account' || isMusic(p)));
    if (this.#lately(this.#plays).length < kept.length) this.#write(this.#plays);
    this.name = this.problem = '';
  }

  /** Calls listener('now') on every change and listener('sound', levels) while listening. */
  on(listener) { this.#listeners.add(listener); return () => this.#listeners.delete(listener); }
  #tell(...news) { for (const listener of this.#listeners) listener(...news); }

  open() {
    if (this.#closed) return;
    const child = (this.#child = this.#start()), began = this.#clock();
    const again = () => {
      if (this.#closed || this.#child !== child) return;
      this.#child = null;
      this.#wait = this.#clock() - began > 60_000 ? 2000 : Math.min(this.#wait * 2, 60_000);
      setTimeout(() => this.open(), this.#wait).unref();
    };
    child.on('error', again).on('exit', again);
    createInterface({ input: child.stdout }).on('line', (line) => this.take(line));
  }

  close() {
    this.#closed = true;
    this.#keep();
    this.#child?.kill();
  }

  /** One line from the reader. */
  take(line) {
    let said;
    try { said = JSON.parse(line); } catch { return; }
    if (said?.bands) return void this.hear(said.bands);
    this.report('computer', said);
  }

  /**
   * What the `computer` or the Spotify `account` is playing. The one that plays is shown, and the
   * account when both do: it is the owner's music, on whichever device.
   */
  report(from, said) {
    if (!['playing', 'paused', 'off'].includes(said?.state) || (said.state !== 'off' && !words(said.title).trim())) return;
    if (from === 'computer' && said.state !== 'off' && !isMusic(said)) said = { state: 'off' }; // a video, a call or a podcast
    this.#said[from] = { said, at: this.#clock() };
    const is = (who, state) => this.#said[who]?.said.state === state, other = this.#lead === 'computer' ? 'account' : 'computer';
    const lead = ['account', 'computer'].find((who) => is(who, 'playing')) || [this.#lead, other].find((who) => is(who, 'paused')) || 'computer';
    if (lead !== from && lead === this.#lead) return; // the other one is shown, and has not changed
    this.#lead = lead;
    const { said: best = { state: 'off' }, at = 0 } = this.#said[lead] || {};
    this.#show(best.state === 'playing' ? { ...best, progress_ms: time(best.progress_ms) + this.#clock() - at } : best);
  }

  #show(said) {
    if (this.#song?.state === 'playing') this.#heard += this.#clock() - this.#at;
    const next = said.state === 'off' ? null : {
      state: said.state, title: words(said.title), artist: words(said.artist), album: words(said.album), app: appName(words(said.app), words(said.player)),
      duration: time(said.duration_ms), progress: time(said.progress_ms), art: this.#keepCover(said.cover), url: null, playedAt: null,
    };
    if (next?.app === 'spotify') next.url = /^https:\/\/open\.spotify\.com\//.test(said.url) ? words(said.url) : `https://open.spotify.com/search/${encodeURIComponent(`${next.title} ${next.artist}`)}`;
    // The song is over when another begins, and also when the same one starts again.
    const again = same(next, this.#song) && next.duration && next.progress < 5000 && this.#song.progress > next.duration / 2;
    if (!same(next, this.#song) || again) {
      this.#keep();
      this.#heard = 0;
      this.#ears.forget();
    } else if (!next.art) next.art = this.#song.art;
    [this.#song, this.#at, this.#from, this.name, this.problem] = [next, this.#clock(), this.#lead, words(said.player), words(said.error)];
    this.#tell('now');
  }

  /** The last song of the account, for when it ended before anything here heard of it. */
  earlier(said) {
    const before = this.#plays[0], title = words(said.title), artist = words(said.artist);
    if (this.#song || !title.trim()) return;
    if (same(before, { title, artist })) {
      if (before.art || !(before.art = this.#keepCover(said.cover))) return; // the cover came later
      return void this.#tell('now');
    }
    if (!(said.playedAt > (before?.playedAt || 0))) return;
    this.#plays = [{ title, artist, album: words(said.album), app: appName(words(said.app), ''), duration: 0, art: this.#keepCover(said.cover), url: /^https:\/\/open\.spotify\.com\//.test(said.url) ? said.url : null, progress: 0, playedAt: said.playedAt, from: 'account' }, ...this.#plays].slice(0, KEPT);
    this.#tell('now');
  }

  /** Whether the song shown is what this computer sounds like. A song on a phone is not, nor is a video. */
  get #heardHere() {
    const { said } = this.#said.computer || {};
    return said?.state === 'playing' && (this.#lead === 'computer' || said.title === this.#song?.title);
  }

  hear(bands) {
    const levels = this.#ears.hear(bands, this.#clock());
    if (levels && this.#heardHere) this.#tell('sound', levels);
    return Boolean(levels);
  }

  async now() {
    if (!this.#song) return this.#plays.length ? { ...this.#plays[0], state: 'last' } : { state: 'off' };
    return { ...later(this.#song, this.#clock() - this.#at), ...(this.#heardHere ? { tempo: this.#ears.tempo, energy: this.#ears.energy } : {}) };
  }

  async recent(count) {
    return this.#plays.filter((play, i) => !same(play, this.#plays[i - 1])).slice(0, count);
  }

  async top(count) {
    const counts = new Map();
    for (const play of this.#lately(this.#plays)) {
      const key = `${play.title}\n${play.artist}`, seen = counts.get(key);
      counts.set(key, { play: seen?.play || play, times: (seen?.times || 0) + 1 });
    }
    return [...counts.values()].sort((a, b) => b.times - a.times).slice(0, count).map(({ play }) => play);
  }

  /** The bytes behind an address that now() gave. */
  async cover(art) {
    const name = /^\/api\/cover\/([0-9a-f]{16})$/.exec(art || '')?.[1];
    return name ? this.#covers.get(name) || this.#files.read(`covers/${name}`) : null;
  }

  #keepCover(base64) {
    if (typeof base64 !== 'string' || base64.length > 2_000_000) return null;
    const data = Buffer.from(base64, 'base64');
    if (!isJpeg(data) && !isPng(data)) return null;
    const name = createHash('sha256').update(data).digest('hex').slice(0, 16);
    this.#covers.delete(name);
    this.#covers.set(name, data);
    if (this.#covers.size > COVERS) this.#covers.delete(this.#covers.keys().next().value);
    return `/api/cover/${name}`;
  }

  /** Writes the current song into the history, if it was listened to. */
  #keep() {
    const song = this.#song;
    if (song?.state === 'playing') [this.#heard, this.#at] = [this.#heard + this.#clock() - this.#at, this.#clock()];
    if (!song || this.#heard < Math.min(LISTENED, song.duration / 2 || LISTENED)) return;
    const { title, artist, album, app, duration, art, url } = song;
    this.#heard = 0;
    this.#write([{ title, artist, album, app, duration, art, url, progress: 0, playedAt: this.#clock(), from: this.#from }, ...this.#plays], art);
  }

  /** The songs of the last month. Older ones are not kept. */
  #lately(plays) { return plays.filter(({ playedAt }) => playedAt > this.#clock() - MONTH).slice(0, KEPT); }

  /** Forgets every song that the account told about, for when it is disconnected. */
  forget() {
    this.#write(this.#plays.filter(({ from }) => from !== 'account'));
    this.#tell('now');
  }

  #write(plays, art) {
    const before = new Set(this.#plays.slice(0, COVERS).map((p) => p.art));
    this.#plays = this.#lately(plays);
    try {
      this.#files.save('history.json', this.#plays);
      const file = (address) => `covers/${address.split('/').pop()}`, data = art && this.#covers.get(art.split('/').pop());
      if (data) this.#files.save(file(art), data);
      const after = new Set(this.#plays.slice(0, COVERS).map((p) => p.art));
      for (const old of before) if (old && !after.has(old)) rmSync(this.#files.path(file(old)), { force: true });
    } catch { /* a full disk should not stop the music */ }
  }
}
