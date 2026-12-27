// Sends what is playing to the website, as rarely as it can and as little as it can.
import { coverFits, idOf } from '../src/share.js';
import { later } from '../src/source.js';
import { mayShare } from './music.js';

const SECOND = 1000, MINUTE = 60 * SECOND;
const GAP = 2 * SECOND; // between two messages, counted from the answer
const REFRESH = 5 * MINUTE; // the site stops believing a song after 15
const SEEK = 3 * SECOND;
const PATIENCE = 10 * SECOND;
const LONGEST = 5 * MINUTE; // between tries while the site is away
const FIELDS = ['state', 'title', 'artist', 'album', 'url', 'duration', 'progress', 'playedAt', 'app', 'tempo', 'energy'];

const pick = (now) => Object.fromEntries(FIELDS.filter((key) => now[key] != null).map((key) => [key, now[key]]));
const sameSong = (a, b) => a?.title === b?.title && a?.artist === b?.artist;
const sameCover = (a, b) => a === b || Boolean(a && b && Buffer.compare(a, b) === 0);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * address  of the website, such as https://spindle-widgets.vercel.app
 * secret   from newSecret() in src/share.js, kept on this computer
 * all      share everything that plays, not only music
 *
 * tell({now, recent, cover}) may be called as often as you like; `cover` is bytes, or null.
 * stop() removes everything from the website. Closing the app needs no call: the song ages by itself.
 * `problem` says what is wrong at the moment, as {code, fix}, or is null.
 */
export function sharer({ address, secret, fetch: send = fetch, clock = Date.now, all = false, log = console.error }) {
  const url = new URL('/api/share', address), id = idOf(secret);
  if (url.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('Songs are only shared over https.');

  let wanted = null; // {now, recent, cover, at}: the latest, whether sent or not
  let sent = null; // what the site has
  let refused = null; // a message the site will never take
  let music = null; // the last thing that was allowed out
  let problem = null, coverProblem = null, failures = 0, next = 0, timer = null, busy = null, stopped = false;

  function tell({ now, recent = [], cover = null }) {
    if (stopped) return;
    const at = clock(), may = (moment) => Boolean(moment?.title) && (all || mayShare(moment));
    let moment = pick(now);
    if (now.state !== 'off' && !may(now)) {
      // A video or a call. Outside, it looks as if the music simply ended.
      const before = !music && recent.find(may);
      if (before) music = { now: pick(before), cover: null };
      if (music && !music.ended) music.ended = music.now.playedAt ?? at;
      moment = music ? { ...music.now, state: 'last', progress: 0, playedAt: music.ended } : { state: 'off' };
      cover = music?.cover ?? null;
    } else if (now.state !== 'off') {
      if (!cover && sameSong(music?.now, now)) cover = music.cover;
      music = { now: moment, cover };
    } else cover = null;
    wanted = { now: moment, recent: recent.filter(may).slice(0, 6).map(({ state, progress, ...song }) => pick(song)), cover: usable(cover), at };
    plan();
  }

  let checked = {};
  function usable(cover) {
    if (!cover) return null;
    if (!sameCover(checked.cover, cover)) {
      checked = { cover, fits: coverFits(cover) };
      coverProblem = checked.fits ? null : { code: 'cover_skipped', fix: `The cover (${Math.ceil(cover.length / 1024)} KB) is not a JPEG or PNG of at most 60 KB and 640 pixels, so the song is shared without it.` };
      if (coverProblem) log(`spindle: ${coverProblem.fix}`);
    }
    return checked.fits ? cover : null;
  }

  function differs(a, b) {
    if (!b || a.now.state !== b.now.state || !sameSong(a.now, b.now)) return true;
    if (['album', 'url', 'app'].some((key) => a.now[key] !== b.now[key]) || (a.cover && !sameCover(a.cover, b.cover))) return true;
    if (Math.abs((a.now.duration || 0) - (b.now.duration || 0)) > SEEK || Boolean(a.now.tempo) > Boolean(b.now.tempo)) return true;
    const place = ({ now, at }) => later({ progress: 0, ...now }, Math.max(a.at, b.at) - at).progress;
    return ['playing', 'paused'].includes(a.now.state) && Math.abs(place(a) - place(b)) > SEEK;
  }

  /** Decides when to send next, if at all. */
  function plan() {
    clearTimeout(timer);
    if (stopped || busy || !wanted) return;
    let at = Infinity;
    if (differs(wanted, sent)) {
      if (!refused || differs(wanted, refused)) at = next;
    } else if (wanted.now.state === 'playing') {
      const { progress = 0, duration = 0 } = wanted.now;
      const due = Math.max(sent.at + REFRESH, next);
      if (!duration || progress + due - wanted.at < duration) at = due; // no use after its end
    }
    if (at === Infinity) return;
    timer = setTimeout(() => { busy = deliver().finally(() => { busy = null; plan(); }); }, Math.max(0, at - clock()));
    timer.unref?.();
  }

  async function post(body) {
    return send(url.href, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret, ...body }),
      redirect: 'error', signal: AbortSignal.timeout(PATIENCE), // never follow with a secret in hand
    });
  }

  async function deliver() {
    const { now, recent, cover, at } = wanted, time = clock(), current = later({ progress: 0, ...now }, time - at);
    // The site keeps the cover with the song, so a pause does not carry it again.
    const known = Boolean(cover) && sameSong(sent?.now, now) && sameCover(sent.cover, cover);
    const message = { now: current, recent, ...(cover && !known && { cover: Buffer.from(cover).toString('base64') }) };
    let status = 0, answer = {}, wait = 0;
    try {
      const response = await post(message);
      status = response.status;
      wait = Math.min(Number(response.headers.get('Retry-After')) || 0, 3600) * SECOND;
      answer = (await response.json().catch(() => null)) ?? {};
    } catch { /* unreachable */ }

    if (status === 200) {
      sent = { now: current, cover: known && answer.cover === false ? null : cover, at: time };
      [refused, problem, failures, next] = [null, null, 0, clock() + GAP];
      return;
    }
    const before = problem?.code;
    problem = { code: String(answer.error ?? 'unreachable'), fix: String(answer.fix ?? 'The website did not answer. The app keeps trying.') };
    if (problem.code !== before) log(`spindle: sharing: ${problem.code}`);
    if (status === 400 || status === 413) {
      refused = { now, cover, at }; // the same again would be refused again
      next = clock() + GAP;
      return;
    }
    failures++;
    next = clock() + Math.max(wait, status === 501 ? LONGEST : Math.min(5 * SECOND * 2 ** (failures - 1), LONGEST));
  }

  /** True when the website has confirmed that nothing is left. */
  async function stop() {
    stopped = true;
    clearTimeout(timer);
    await busy; // or a song on its way could arrive after this
    for (const wait of [0, 2 * SECOND, 5 * SECOND]) {
      if (wait) await pause(wait);
      const answer = await post({ off: true }).catch(() => null);
      if (answer?.ok) {
        problem = coverProblem = null;
        return true;
      }
    }
    problem = { code: 'not_removed', fix: 'The website could not be reached to remove your songs. Turn sharing on and off again later. They disappear by themselves after 7 days.' };
    return false;
  }

  return { id, tell, stop, get problem() { return problem ?? coverProblem; } };
}
