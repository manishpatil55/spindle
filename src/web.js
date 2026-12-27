// The web side: one function that answers with a picture, or with JSON.
//
//   /api/spotify                a picture; see the README for theme, mode and colours
//   /api/spotify?format=json    the same moment as data (also at /api/now-playing)
//   /api/spotify?format=open    goes to the song on Spotify, for a picture that is a link
//   /api/themes                 what there is to choose from
//   /api/health                 what is wrong, if anything, and how to fix it
import { demo } from './demo.js';
import { coverOf, draw, themes } from './draw.js';
import { fromCover } from './palette.js';

const LOGIN_DAYS = 180; // how long Spotify lets a login live
const ROWS = 6; // songs in a theme that lists them
const ONCE = 1_700_000_000_000;
const PICTURE = { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:" };

/**
 * source  where the music is read from: {now(), recent(n), top(n), cover(url)}
 * shared  finds the source behind a share id, if this site keeps any
 * open    whether other websites may read the answers
 */
export function site({ source, shared, clock = Date.now, env = {}, open = true, log = console.error }) {
  return async function answer(request) {
    const url = new URL(request.url), ask = url.searchParams;
    const pick = (name, allowed) => (allowed.includes(ask.get(name)) ? ask.get(name) : allowed[0]);
    const kind = ask.get('format') || url.pathname.split('/').pop(), invented = ask.has('demo'), steady = invented && !['json', 'now-playing'].includes(kind);
    const time = steady ? () => ONCE : clock; // the picture of an example is kept, so it is always drawn at the same moment
    const from = invented ? demo(ask.get('demo'), ask.get('state'), time, steady) : ask.has('from') && shared ? shared(ask.get('from')) : source;
    const look = { mode: pick('mode', ['dark', 'light']), body: colour(ask.get('background_color')), border: colour(ask.get('border_color')) };

    let response;
    if (kind === 'json' || kind === 'now-playing') response = await data(from, look);
    else if (kind === 'themes') response = Response.json(Object.entries(themes).map(([id, { name, group, about, size, lists = false }]) => ({ id, name, group, about, size, lists, cover: coverOf(id) })));
    else if (kind === 'health') response = await health(from);
    else if (kind === 'open') response = await visit(from);
    else response = await picture(from, ask.get('theme'), pick('show', ['recent', 'top']), look, time);
    const keep = invented && response.headers.get('Content-Type') === PICTURE['Content-Type']; // the same every time
    const headers = { 'Cache-Control': keep ? 'max-age=3600' : 'no-cache, max-age=0', 'Vercel-CDN-Cache-Control': keep ? 'max-age=3600' : 'max-age=5', 'X-Content-Type-Options': 'nosniff', ...(open && { 'Access-Control-Allow-Origin': '*' }) };
    for (const [name, value] of Object.entries(headers)) if (!response.headers.has(name)) response.headers.set(name, value);
    return response;
  };

  /** Always a picture. An error page here would show up as a broken image in a README. */
  async function picture(from, name, show, look, time) {
    let svg;
    try {
      svg = draw(name, { ...look, at: time(), ...(await scene(from, Object.hasOwn(themes, name) && themes[name].lists, show)) });
    } catch (error) {
      report(error);
      svg = draw(name, { ...look, at: time(), now: { state: 'off' } });
    }
    return new Response(svg, { headers: PICTURE });
  }

  async function scene(from, lists, show) {
    if (lists && show === 'top') {
      try {
        const plays = await from.top(ROWS);
        return { now: { ...plays[0], state: plays.length ? 'last' : 'off', progress: 0 }, plays, show, cover: await from.cover(plays[0]?.art) };
      } catch (problem) {
        if (problem.code !== 'missing_permission') throw problem;
        report(problem); // an older login: show recent songs, under their own heading
      }
    }
    const now = await from.now();
    if (!lists) return { now, cover: await from.cover(now.art) };
    let plays = await from.recent(ROWS);
    if (now.state === 'playing' || now.state === 'paused') plays = [{ ...now, playedAt: null }, ...plays.filter((p) => p.title !== now.title || p.artist !== now.artist)];
    return { now, plays, cover: await from.cover(now.art || plays[0]?.art) };
  }

  /** The current song, or the last one, as plain values. */
  async function data(from, look) {
    try {
      const now = await from.now(), cover = await from.cover(now.art), on = now.state === 'playing' || now.state === 'paused';
      return Response.json({
        state: now.state, is_playing: now.state === 'playing',
        title: now.title ?? null, artist: now.artist ?? null, album: now.album ?? null, art: now.art ?? null, url: now.url ?? null,
        progress_ms: on && now.duration ? Math.round(now.progress) : null, duration_ms: now.duration || null,
        played_at: now.playedAt ? Math.round(now.playedAt / 1000) : null, app: now.app ?? null,
        tempo: now.tempo ?? null, energy: now.energy ?? null,
        colors: fromCover(cover, look.mode, look.body === 'none' ? null : look.body),
      });
    } catch (error) {
      report(error);
      const known = Boolean(error.code && error.fix);
      return Response.json(
        { error: known ? error.code : 'unexpected', fix: known ? error.fix : 'See the function logs.' },
        { status: 503, headers: { 'Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'no-store' } },
      );
    }
  }

  /** A README cannot know the address of the next song, so its link comes here. */
  async function visit(from) {
    const url = await from.now().then((now) => now.url, report);
    return new Response(null, { status: 302, headers: { Location: /^https:\/\//.test(url || '') ? url : 'https://open.spotify.com/' } });
  }

  async function health(from) {
    const result = { ok: true };
    try {
      await from.now();
    } catch (problem) {
      Object.assign(result, { ok: false, problem: problem.code || 'unexpected', fix: problem.fix || 'See the function logs.' });
    }
    const connected = Date.parse(env.SPOTIFY_CONNECTED_ON || '');
    if (connected) result.login_days_left = LOGIN_DAYS - Math.floor((clock() - connected) / 86_400_000);
    return Response.json(result, { status: result.ok ? 200 : 503 });
  }

  function report(error) { log(error.code ? `spindle: ${error.message}` : error); }
}

/** A hex colour from the address, with or without #. Anything else is ignored. */
function colour(value) {
  value = (value || '').replace(/^#/, '').toLowerCase();
  if (value === 'none') return value;
  if (/^[0-9a-f]{3}$/.test(value)) value = [...value].map((digit) => digit + digit).join('');
  return /^[0-9a-f]{6}$/.test(value) ? `#${value}` : null;
}
