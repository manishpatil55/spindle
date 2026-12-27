// Writes what this computer plays into the owner's ListenBrainz, so that their website and README show it too.
// Not Spotify, which ListenBrainz follows by itself: those songs would be there twice.
import { rmSync } from 'node:fs';
import { mayLog } from './music.js';

const API = 'https://api.listenbrainz.org/1/', CLIENT = 'Spindle', QUEUE = 'diary.json';
const SECOND = 1000, MINUTE = 60 * SECOND;
const HEARD = 4 * MINUTE; // ListenBrainz counts a song after this, or after half of it
const SETTLED = 3 * SECOND; // a song or a pause that lasts less is not told
const GAP = 2 * SECOND; // between two messages, counted from the answer
const PATIENCE = 20 * SECOND, REFUSED = 10 * MINUTE, LONGEST = 10 * MINUTE;
const BATCH = 100, KEPT = 1000;

const same = (a, b) => a?.title === b?.title && a?.artist === b?.artist;
const words = (value) => (typeof value === 'string' ? value.replace(/\p{Cc}+/gu, ' ').trim().slice(0, 500) : '');
const time = (value) => (Number.isFinite(value) && value > 0 ? Math.round(value) : 0);

/**
 * token  of the owner, which stays on this computer
 * here   marks the songs of this computer, to know them when they come back
 *
 * hold(true) says nothing of what is on, while another device plays. Songs are still written down.
 * hear() takes what a reader says. Songs that cannot be sent wait in a file.
 */
export function diary({ token, here, version, files, fetch: send = fetch, clock = Date.now }) {
  let song = null, playing = false, held = false, at = 0; // the current song, and when it was last looked at
  let told = null, changed = 0; // the song ListenBrainz believes is on, and when the music last changed
  let waiting = files.load(QUEUE, []), batch = BATCH;
  let problem = null, failures = 0, next = 0, timer = null, busy = false, stopped = false;

  /** Adds the time since the last look, and writes the song down once it was heard enough. */
  function count() {
    const now = clock();
    if (playing) { song.heard += now - at; song.place += now - at; }
    at = now;
    if (!song || song.done || song.heard < enough(song)) return;
    song.done = true;
    const { title, artist, album, player, duration, began } = song;
    waiting = [...waiting, { title, artist, album, player, duration, began }].slice(-KEPT);
    keep();
  }
  const current = () => (playing && !held ? song : null);
  const enough = ({ duration }) => Math.min(duration / 2 || HEARD, HEARD);
  const keep = () => { try { files.save(QUEUE, waiting); } catch { /* a full disk should not stop the music */ } };

  function hear(said) {
    if (stopped) return;
    count();
    const on = said.state !== 'off' && mayLog(said) && words(said.title) && words(said.artist);
    const heard = on && { title: words(said.title), artist: words(said.artist), album: words(said.album), player: words(said.player), duration: time(said.duration_ms), place: time(said.progress_ms) };
    const again = heard && same(heard, song) && heard.duration && heard.place < 5000 && song.place > heard.duration / 2;
    const before = song, was = playing;
    if (!heard) song = null;
    else if (!same(heard, song) || again) song = { ...heard, began: at, heard: 0, done: false };
    else Object.assign(song, heard); // the length and the album can come later
    playing = Boolean(song) && said.state === 'playing';
    if (song !== before || playing !== was) changed = at;
    plan();
  }

  function hold(on) {
    if (stopped || on === held) return;
    count();
    [held, changed] = [on, at];
    if (held) told = null; // the other song has taken its place
    plan();
  }

  /** What to say next, as {path, body, then}, or null. */
  function message() {
    const on = current();
    if (told !== on && clock() >= changed + SETTLED) {
      // It ignores a song that it believes is on already, so a repeated one is taken away first.
      if (told && (!on || same(told, on))) return { path: 'playing-now/delete', body: { client: CLIENT }, then: () => { told = null; } };
      if (on) return { path: 'submit-listens', body: { listen_type: 'playing_now', payload: [listen(on)] }, then: () => { told = on; } };
    }
    if (!waiting.length) return null;
    const songs = waiting.slice(0, batch);
    return {
      path: 'submit-listens', songs,
      body: { listen_type: songs.length > 1 ? 'import' : 'single', payload: songs.map((one) => ({ listened_at: Math.floor(one.began / SECOND), ...listen(one) })) },
      then: () => { waiting = waiting.slice(songs.length); batch = BATCH; keep(); },
    };
  }
  const listen = ({ title, artist, album, player, duration }) => ({
    track_metadata: {
      artist_name: artist, track_name: title, ...(album && { release_name: album }),
      additional_info: { ...(player && { media_player: player }), submission_client: CLIENT, submission_client_version: version, spindle: here, ...(duration && { duration_ms: duration }) },
    },
  });

  function plan() {
    clearTimeout(timer);
    if (stopped || busy) return;
    const now = clock(), times = [];
    if (told !== current()) times.push(Math.max(next, changed + SETTLED));
    if (waiting.length) times.push(next);
    if (playing && !song.done) times.push(now + enough(song) - song.heard);
    if (!times.length) return;
    timer = setTimeout(async () => {
      count();
      if (clock() >= next) {
        busy = true;
        await deliver().catch(console.error);
        busy = false;
      }
      plan();
    }, Math.max(0, Math.min(...times) - now));
    timer.unref?.();
  }

  const post = (path, body) => send(API + path, {
    method: 'POST', body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(PATIENCE), // never follow with a token in hand
    headers: { Authorization: `Token ${token}`, 'Content-Type': 'application/json', 'User-Agent': `${CLIENT}/${version}` },
  });

  async function deliver() {
    const say = message();
    if (!say) return;
    const answer = await post(say.path, say.body).catch(() => null), status = answer?.status;
    if (stopped) return;
    if (status === 200 || (status === 404 && !say.songs) || (status === 400 && (!say.songs || say.songs.length === 1))) {
      say.then(); // or it never takes this one
      [problem, failures, next] = [null, 0, clock() + GAP];
    } else if (status === 400) {
      [batch, next] = [1, clock() + GAP]; // one of them is the reason: see which
    } else if (status === 401 || status === 403) {
      problem = 'ListenBrainz refused the songs of this computer. Confirm your email there, or turn this off and on with a new user token.';
      next = clock() + REFUSED;
    } else {
      const asked = status === 429 && Number(answer.headers.get('X-RateLimit-Reset-In') || answer.headers.get('Retry-After'));
      if (!asked && ++failures > 2) problem = 'ListenBrainz did not answer. The songs of this computer wait here, and go later.';
      next = clock() + (asked ? asked * SECOND : Math.min(5 * SECOND * 2 ** (failures - 1), LONGEST));
    }
  }

  /** Stops, and says that nothing is on. Waiting songs stay in their file. */
  function stop() {
    if (stopped) return;
    count();
    stopped = true;
    clearTimeout(timer);
    if (told) post('playing-now/delete', { client: CLIENT }).catch(() => {});
  }

  return {
    hear, hold, stop,
    begin: plan,
    /** Stops, and forgets the songs that wait. */
    forget() { stop(); rmSync(files.path(QUEUE), { force: true }); },
    get problem() { return problem; },
  };
}

/** The member that a token belongs to, as {name}, or {fix}, what to do about it. */
export async function owner(token, version, get = fetch) {
  const answer = await get(`${API}validate-token`, { headers: { Authorization: `Token ${token}`, 'User-Agent': `${CLIENT}/${version}` }, redirect: 'error', signal: AbortSignal.timeout(PATIENCE) }).then((response) => response.ok && response.json()).catch(() => null);
  if (!answer) return { fix: 'ListenBrainz did not answer. Try again in a moment.' };
  return answer.valid && answer.user_name ? { name: answer.user_name } : { fix: 'ListenBrainz does not know this user token. Copy it again from your settings there.' };
}
